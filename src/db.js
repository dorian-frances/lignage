// Couche de persistance : Supabase quand configuré, sinon mode local (localStorage).
// Toutes les mutations sont optimistes côté UI ; la persistance se fait ici, en arrière-plan.

import { createClient } from '@supabase/supabase-js'
import { seedPeople, seedEvents, seedPlaces } from './seed.js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey) : null
export const mode = supabase ? 'supabase' : 'local'

const LS_KEY = 'lignage-data-v1'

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

// ---- chargement ----

export async function loadAll() {
  if (!supabase) {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) {
      try { return JSON.parse(raw) } catch { /* données corrompues → seed */ }
    }
    return { people: seedPeople, events: seedEvents, places: seedPlaces }
  }
  const [pe, pl, ev, pa] = await Promise.all([
    supabase.from('people').select('*'),
    supabase.from('places').select('*'),
    supabase.from('events').select('*'),
    supabase.from('event_participants').select('*').order('position')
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

// Peuple une base vide avec le jeu de démonstration.
export async function seedRemote() {
  if (!supabase) return
  await supabase.from('places').insert(seedPlaces).then(r => onError('seed lieux')(r.error))
  await supabase.from('people').insert(seedPeople).then(r => onError('seed personnes')(r.error))
  await supabase.from('events').insert(seedEvents.map(({ parts, ...e }) => e)).then(r => onError('seed événements')(r.error))
  const parts = seedEvents.flatMap(e => e.parts.map(([person_id, role], i) => ({ event_id: e.id, person_id, role, position: i })))
  await supabase.from('event_participants').insert(parts).then(r => onError('seed participants')(r.error))
}

// ---- mutations ----
// En mode local, l'app appelle saveSnapshot après chaque mutation ; les fonctions
// unitaires ci-dessous ne font alors rien.

export function saveSnapshot({ people, events, places }) {
  if (supabase) return
  localStorage.setItem(LS_KEY, JSON.stringify({ people, events, places }))
}

export function upsertPerson(p) {
  if (!supabase) return
  supabase.from('people').upsert(p).then(r => onError('personne')(r.error))
}

export function deletePersonRemote(id) {
  if (!supabase) return
  // Les participations sont supprimées en cascade ; on nettoie ensuite
  // les événements restés sans participant, comme le fait l'UI.
  supabase.from('people').delete().eq('id', id)
    .then(async r => {
      onError('suppression personne')(r.error)
      const { data, error } = await supabase.rpc('delete_orphan_events')
      onError('nettoyage événements orphelins')(error)
      return data
    })
}

export function upsertPlace(pl) {
  if (!supabase) return
  supabase.from('places').upsert(pl).then(r => onError('lieu')(r.error))
}

export function insertEvent(e) {
  if (!supabase) return
  const { parts, ...row } = e
  supabase.from('events').insert(row).then(async r => {
    if (r.error) return onError('événement')(r.error)
    const rows = parts.map(([person_id, role], i) => ({ event_id: e.id, person_id, role, position: i }))
    const r2 = await supabase.from('event_participants').insert(rows)
    onError('participants')(r2.error)
  })
}

export function deleteEventRemote(id) {
  if (!supabase) return
  supabase.from('events').delete().eq('id', id).then(r => onError('suppression événement')(r.error))
}
