// Couche de persistance : Supabase quand configuré, sinon mode local (localStorage).
// Toutes les mutations sont optimistes côté UI ; la persistance se fait ici, en arrière-plan.
// Les données appartiennent toujours à un arbre (`setTree` avant tout accès).

import { createClient } from '@supabase/supabase-js'
import { seedPeople, seedEvents, seedPlaces } from './seed.js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey) : null
export const mode = supabase ? 'supabase' : 'local'

const TREES_KEY = 'lignage-trees'
const LAST_TREE_KEY = 'lignage-last-tree'
const LEGACY_KEY = 'lignage-data-v1'
const dataKey = (id) => 'lignage-tree-' + id

let currentTree = null
export function setTree(id) { currentTree = id }

export const getLastTree = () => localStorage.getItem(LAST_TREE_KEY)
export const rememberTree = (id) => localStorage.setItem(LAST_TREE_KEY, id)
export const forgetLastTree = () => localStorage.removeItem(LAST_TREE_KEY)

const onError = (label) => (err) => {
  if (err) console.error('[lignage] échec de persistance —', label, err)
}

// ---- session ----

export async function getSession() {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onAuthChange(cb) {
  if (!supabase) return
  supabase.auth.onAuthStateChange((_ev, session) => cb(session))
}

export function signInWithGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  })
}

export function signOut() {
  return supabase.auth.signOut()
}

// ---- arbres ----

const readLocalTrees = () => JSON.parse(localStorage.getItem(TREES_KEY) || 'null')
const writeLocalTrees = (trees) => localStorage.setItem(TREES_KEY, JSON.stringify(trees))

// ---- partage ----

export async function listMembers(treeId) {
  if (!supabase) return []
  const { data, error } = await supabase.from('tree_members').select('*').eq('tree_id', treeId).order('email')
  if (error) throw error
  return data
}

// L'invitation vaut par l'adresse : la personne n'a pas besoin d'exister comme
// compte, l'accès s'ouvrira à sa première connexion.
export async function shareTree(treeId, email, role) {
  if (!supabase) return
  const { error } = await supabase.from('tree_members')
    .upsert({ tree_id: treeId, email: email.trim().toLowerCase(), role }, { onConflict: 'tree_id,email' })
  if (error) throw error
}

export async function unshareTree(treeId, email) {
  if (!supabase) return
  const { error } = await supabase.from('tree_members').delete().eq('tree_id', treeId).eq('email', email)
  if (error) throw error
}

export async function listTrees() {
  if (!supabase) {
    let trees = readLocalTrees()
    if (!trees) {
      trees = []
      // Migration : les données d'avant la notion d'arbre deviennent un premier arbre.
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy) {
        const id = 'famillevasse_' + Math.random().toString(36).slice(2, 7)
        trees = [{ id, name: 'famille vasseur', created_at: new Date().toISOString() }]
        localStorage.setItem(dataKey(id), legacy)
        localStorage.removeItem(LEGACY_KEY)
      }
      writeLocalTrees(trees)
    }
    return { trees, membres: [] }
  }
  // La RLS fait remonter les arbres possédés *et* ceux auxquels on est invité ;
  // les adhésions permettent d'en déduire le rôle sans requête par arbre.
  //
  // Le front est déployé indépendamment de la base : `tree_members` peut ne pas
  // encore exister quand cette version arrive en ligne. Son absence prive du
  // partage, elle ne doit pas priver de ses propres arbres.
  const [arbres, adhesions] = await Promise.all([
    supabase.from('trees').select('*').order('created_at'),
    supabase.from('tree_members').select('tree_id,email,role')
  ])
  if (arbres.error) throw arbres.error
  if (adhesions.error) {
    console.warn('[lignage] partage indisponible — le schéma est-il à jour ?', adhesions.error)
    return { trees: arbres.data, membres: [] }
  }
  return { trees: arbres.data, membres: adhesions.data }
}

export async function createTree({ id, name }) {
  const tree = { id, name, created_at: new Date().toISOString() }
  if (!supabase) {
    writeLocalTrees((readLocalTrees() || []).concat([tree]))
    localStorage.setItem(dataKey(id), JSON.stringify({ people: [], events: [], places: [] }))
    return tree
  }
  const { error } = await supabase.from('trees').insert({ id, name })
  if (error) throw error
  return tree
}

export async function deleteTree(id) {
  if (!supabase) {
    writeLocalTrees((readLocalTrees() || []).filter(t => t.id !== id))
    localStorage.removeItem(dataKey(id))
    return
  }
  // Les entités de l'arbre sont supprimées en cascade (cf. schema.sql).
  const { error } = await supabase.from('trees').delete().eq('id', id)
  if (error) throw error
}

// ---- chargement ----

export async function loadAll() {
  if (!supabase) {
    const raw = localStorage.getItem(dataKey(currentTree))
    if (raw) {
      try { return JSON.parse(raw) } catch { /* données corrompues → vide */ }
    }
    return { people: [], events: [], places: [] }
  }
  const [pe, pl, ev, pa] = await Promise.all([
    supabase.from('people').select('*').eq('tree_id', currentTree),
    supabase.from('places').select('*').eq('tree_id', currentTree),
    supabase.from('events').select('*').eq('tree_id', currentTree),
    supabase.from('event_participants')
      .select('event_id,person_id,role,position,events!inner(tree_id)')
      .eq('events.tree_id', currentTree)
      .order('position')
  ])
  const firstErr = pe.error || pl.error || ev.error || pa.error
  if (firstErr) throw firstErr
  const partsByEvent = {}
  for (const row of pa.data) {
    (partsByEvent[row.event_id] = partsByEvent[row.event_id] || []).push([row.person_id, row.role])
  }
  return {
    people: pe.data,
    places: pl.data,
    events: ev.data.map(e => ({ ...e, parts: partsByEvent[e.id] || [] }))
  }
}

// Peuple l'arbre courant (vide) avec le jeu de démonstration.
export async function seedRemote() {
  if (!supabase) return
  const withTree = (rows) => rows.map(r => ({ ...r, tree_id: currentTree }))
  await supabase.from('places').insert(withTree(seedPlaces)).then(r => onError('seed lieux')(r.error))
  await supabase.from('people').insert(withTree(seedPeople)).then(r => onError('seed personnes')(r.error))
  await supabase.from('events').insert(withTree(seedEvents.map(({ parts, ...e }) => e))).then(r => onError('seed événements')(r.error))
  const parts = seedEvents.flatMap(e => e.parts.map(([person_id, role], i) => ({ event_id: e.id, person_id, role, position: i })))
  await supabase.from('event_participants').insert(parts).then(r => onError('seed participants')(r.error))
}

// ---- mutations ----
// En mode local, l'app appelle saveSnapshot après chaque mutation ; les fonctions
// unitaires ci-dessous ne font alors rien.

export function saveSnapshot({ people, events, places }) {
  if (supabase || !currentTree) return
  localStorage.setItem(dataKey(currentTree), JSON.stringify({ people, events, places }))
}

export function upsertPerson(p) {
  if (!supabase) return
  supabase.from('people').upsert({ ...p, tree_id: currentTree }).then(r => onError('personne')(r.error))
}

export function deletePersonRemote(id) {
  if (!supabase) return
  // Les participations sont supprimées en cascade ; on nettoie ensuite
  // les événements de l'arbre restés sans participant, comme le fait l'UI.
  supabase.from('people').delete().eq('id', id)
    .then(async r => {
      onError('suppression personne')(r.error)
      const { error } = await supabase.rpc('delete_orphan_events', { p_tree: currentTree })
      onError('nettoyage événements orphelins')(error)
    })
}

export function upsertPlace(pl) {
  if (!supabase) return
  supabase.from('places').upsert({ ...pl, tree_id: currentTree }).then(r => onError('lieu')(r.error))
}

export function insertEvent(e) {
  if (!supabase) return
  const { parts, ...row } = e
  supabase.from('events').insert({ ...row, tree_id: currentTree }).then(async r => {
    if (r.error) return onError('événement')(r.error)
    const rows = parts.map(([person_id, role], i) => ({ event_id: e.id, person_id, role, position: i }))
    const r2 = await supabase.from('event_participants').insert(rows)
    onError('participants')(r2.error)
  })
}

export function updateEvent(e) {
  if (!supabase) return
  const { parts, id, ...row } = e
  supabase.from('events').update(row).eq('id', id).then(async r => {
    if (r.error) return onError('mise à jour événement')(r.error)
    // On remplace la liste des participants plutôt que d'en calculer le delta :
    // les rôles comme la composition peuvent avoir changé.
    const del = await supabase.from('event_participants').delete().eq('event_id', id)
    if (del.error) return onError('participants (purge)')(del.error)
    const rows = parts.map(([person_id, role], i) => ({ event_id: id, person_id, role, position: i }))
    onError('participants')((await supabase.from('event_participants').insert(rows)).error)
  })
}

export function deleteEventRemote(id) {
  if (!supabase) return
  supabase.from('events').delete().eq('id', id).then(r => onError('suppression événement')(r.error))
}
