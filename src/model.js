// Cœur du modèle : toutes les relations et les dates sont *déduites* des
// événements. Aucune dépendance à Preact ni au DOM — ce module est le contrat
// que couvrent les tests.
//
// Un « état » est un simple objet { people, events, places }.

export const personById = (state, id) => state.people.find(p => p.id === id)
export const placeById = (state, id) => state.places.find(p => p.id === id)

// Les parents d'une personne : les rôles « père »/« mère » de la naissance où
// elle figure comme « enfant ».
export function parentsOf(state, id) {
  const e = state.events.find(x => x.type === 'naissance' && x.parts.some(p => p[0] === id && p[1] === 'enfant'))
  return e ? e.parts.filter(p => p[1] === 'père' || p[1] === 'mère').map(p => p[0]) : []
}

export function childrenOf(state, id) {
  return state.events
    .filter(e => e.type === 'naissance' && e.parts.some(p => p[0] === id && (p[1] === 'père' || p[1] === 'mère')))
    .map(e => (e.parts.find(p => p[1] === 'enfant') || [])[0])
    .filter(Boolean)
}

// Les conjoints déclarés : uniquement via un mariage.
export function spousesOf(state, id) {
  const out = []
  for (const e of state.events.filter(e => e.type === 'mariage')) {
    if (!e.parts.some(p => p[0] === id && (p[1] === 'époux' || p[1] === 'épouse'))) continue
    for (const p of e.parts) {
      if (p[0] !== id && (p[1] === 'époux' || p[1] === 'épouse')) out.push(p[0])
    }
  }
  return out
}

// Les personnes à placer côte à côte dans l'arbre : les conjoints, mais aussi
// les parents d'un même enfant — un couple existe sans acte de mariage.
export function partnersOf(state, id) {
  const out = new Set(spousesOf(state, id))
  for (const e of state.events.filter(e => e.type === 'naissance')) {
    const ps = e.parts.filter(p => p[1] === 'père' || p[1] === 'mère').map(p => p[0])
    if (ps.includes(id)) ps.forEach(p => { if (p !== id) out.add(p) })
  }
  return [...out]
}

export function siblingsOf(state, id) {
  const ps = parentsOf(state, id)
  if (!ps.length) return []
  const s = new Set()
  ps.forEach(p => childrenOf(state, p).forEach(c => { if (c !== id) s.add(c) }))
  return [...s]
}

export function eventsOf(state, id) {
  return state.events
    .filter(e => e.parts.some(x => x[0] === id))
    .sort((a, b) => a.date < b.date ? -1 : 1)
}

// Naissance et décès appartiennent aux événements, pas à la fiche : saisir
// l'événement suffit à dater la carte d'identité.
export function vitalsIndex(events) {
  const m = {}
  const subject = (e, role) => (e.parts.find(p => p[1] === role) || e.parts.find(p => p[1] === 'sujet') || [])[0]
  for (const e of events) {
    if (e.type === 'naissance') {
      const who = subject(e, 'enfant')
      if (who && !(m[who] || {}).birth) m[who] = { ...m[who], birth: e.date || null, bp: e.place || null }
    } else if (e.type === 'décès') {
      const who = subject(e, 'défunt')
      if (who && !(m[who] || {}).death) m[who] = { ...m[who], death: e.date || null, dp: e.place || null }
    }
  }
  return m
}

// Fiche enrichie des dates déduites. Les champs stockés servent de repli
// (données importées ou saisies avant que l'événement n'existe).
export function datedPerson(person, vitals) {
  if (!person) return person
  const v = (vitals || {})[person.id] || {}
  return {
    ...person,
    birth: v.birth || person.birth || null, bp: v.bp || person.bp || null,
    death: v.death || person.death || null, dp: v.dp || person.dp || null
  }
}

// Complétude d'un dossier : la part des informations attendues effectivement
// renseignées. Les critères s'appliquent à la fiche *datée* — la naissance vit
// dans l'événement, pas dans `p.birth`.
//
// Le mariage n'en fait volontairement pas partie : un couple peut divorcer, si
// bien qu'un conjoint « actuel » n'est pas une information qu'un dossier
// puisse détenir. Le mariage reste un événement de la chronologie, et continue
// de rapprocher deux personnes dans l'arbre (cf. `partnersOf`).
export const CRITERES_DOSSIER = [
  { cle: 'naissance', label: 'date de naissance', tenu: (v) => !!v.birth },
  { cle: 'lieu', label: 'lieu de naissance', tenu: (v) => !!v.bp },
  { cle: 'décès', label: 'décès', tenu: (v) => !!v.death },
  { cle: 'profession', label: 'profession', tenu: (v) => !!v.job },
  { cle: 'parents', label: 'parents', tenu: (v, ctx) => ctx.parents.length > 0 },
  { cle: 'événements', label: 'plus de trois événements', tenu: (v, ctx) => ctx.events.length > 3 }
]

// Renvoie le pourcentage et la liste de ce qui manque — l'un ne va pas sans
// l'autre : un chiffre seul n'apprend rien à qui cherche quoi compléter.
export function completude(state, person, vitals) {
  if (!person) return { pct: 0, manquants: CRITERES_DOSSIER.map(c => c.label) }
  const v = datedPerson(person, vitals)
  const ctx = { parents: parentsOf(state, person.id), events: eventsOf(state, person.id) }
  const manquants = CRITERES_DOSSIER.filter(c => !c.tenu(v, ctx))
  const pct = Math.round(((CRITERES_DOSSIER.length - manquants.length) / CRITERES_DOSSIER.length) * 100)
  return { pct, manquants: manquants.map(c => c.label) }
}

// ---- tri des personnes ----
//
// L'ordre par naissance s'appuie sur les dates *déduites* : trier sur le champ
// stocké ne classerait rien, puisqu'il est vide pour toute fiche saisie dans
// l'application. Une personne sans date connue passe en fin de liste, quel que
// soit le sens — elle n'a pas de place légitime dans une chronologie.
export const TRIS = [
  { cle: 'naissance', label: 'naissance' },
  { cle: 'recent', label: 'plus récents' },
  { cle: 'alpha', label: 'a → z' }
]

export function trierPersonnes(people, tri, vitals) {
  const naissance = (p) => (vitals[p.id] || {}).birth || p.birth || null
  const parNom = (a, b) => (a.name || '').localeCompare(b.name || '', 'fr')

  if (tri === 'alpha') return people.slice().sort(parNom)

  const sens = tri === 'recent' ? -1 : 1
  return people.slice().sort((a, b) => {
    const na = naissance(a), nb = naissance(b)
    if (!na && !nb) return parNom(a, b)
    if (!na) return 1
    if (!nb) return -1
    return na === nb ? parNom(a, b) : (na < nb ? -sens : sens)
  })
}

// ---- droits sur un arbre ----
//
// L'interface s'appuie dessus pour masquer ce qui est interdit, mais elle ne
// protège rien : la garantie tient aux politiques RLS de `supabase/schema.sql`.
// Ici on ne fait que refléter la décision de la base.

export const PROPRIETAIRE = 'proprietaire'
export const EDITEUR = 'editeur'
export const LECTEUR = 'lecteur'

// L'invitation se fait par adresse : elle vaut avant même que la personne se
// soit connectée une première fois.
export function roleSurArbre(tree, membres, utilisateur) {
  if (!tree) return null
  if (!utilisateur) return PROPRIETAIRE // mode local : pas de comptes, pas de partage
  if (tree.owner_id && tree.owner_id === utilisateur.id) return PROPRIETAIRE
  const courriel = (utilisateur.email || '').toLowerCase()
  const m = (membres || []).find(x => x.tree_id === tree.id && (x.email || '').toLowerCase() === courriel)
  return m ? m.role : (tree.owner_id ? null : PROPRIETAIRE)
}

export const peutEditer = (role) => role === PROPRIETAIRE || role === EDITEUR
export const peutPartager = (role) => role === PROPRIETAIRE

// ---- contrôles de cohérence ----
//
// Un arbre se dégrade silencieusement : une date saisie de travers ne se voit
// pas, et fausse ensuite tout ce qui en est déduit. Ces contrôles ne portent
// que sur des contradictions *factuelles*, décelables par le calcul — jamais
// sur ce qui serait seulement inhabituel.
//
// Principe directeur : ne rien signaler dont on ne soit certain. Une date
// partielle couvre un intervalle (« 1992 » va du 1ᵉʳ janvier au 31 décembre) ;
// on n'accuse que si les intervalles ne peuvent pas se recouvrir.

const dateParts = (d) => {
  const [y, m, j] = (d || '').split('-')
  return [y ? +y : null, m ? +m : null, j ? +j : null]
}

// Bornes d'une date éventuellement partielle, en AAAAMMJJ comparable.
const bornes = (d) => {
  const [y, m, j] = dateParts(d)
  if (y == null) return null
  if (m == null) return [y * 10000 + 101, y * 10000 + 1231]
  if (j == null) return [y * 10000 + m * 100 + 1, y * 10000 + m * 100 + 31]
  const v = y * 10000 + m * 100 + j
  return [v, v]
}

// `a` est-il certainement postérieur à `b` ? Faux dès qu'un doute subsiste.
const surementApres = (a, b) => {
  const A = bornes(a), B = bornes(b)
  return !!(A && B) && A[0] > B[1]
}

const ecartAnnees = (a, b) => {
  const [ya] = dateParts(a), [yb] = dateParts(b)
  return ya != null && yb != null ? yb - ya : null
}

export const AGE_PARENT_MIN = 12
export const LONGEVITE_MAX = 120
// Un enfant peut naître après la mort de son père : on ne signale qu'au-delà
// d'une année pleine, la précision des dates ne permettant pas mieux.
const TOLERANCE_POSTHUME_ANS = 1

// Une personne est-elle son propre ancêtre ? Une filiation circulaire ferait
// diverger tout parcours de l'arbre, il faut la détecter explicitement.
function ancetreDeLuiMeme(state, id) {
  const vus = new Set()
  const pile = [...parentsOf(state, id)]
  while (pile.length) {
    const n = pile.pop()
    if (n === id) return true
    if (vus.has(n)) continue
    vus.add(n)
    pile.push(...parentsOf(state, n))
  }
  return false
}

// Renvoie la liste des anomalies, chacune rattachée à la personne ou à
// l'événement où l'utilisateur pourra la corriger.
export function anomalies(state, options = {}) {
  const eventLinks = options.eventLinks || (() => true)
  const vitals = vitalsIndex(state.events)
  const out = []
  const ajout = (a) => out.push(a)

  for (const personne of state.people) {
    const v = datedPerson(personne, vitals)

    if (v.birth && v.death && surementApres(v.birth, v.death)) {
      ajout({ code: 'deces-avant-naissance', gravite: 'erreur', personId: personne.id,
        message: `${v.name} : le décès (${v.death}) précède la naissance (${v.birth})` })
    }

    const duree = v.birth && v.death ? ecartAnnees(v.birth, v.death) : null
    if (duree != null && duree > LONGEVITE_MAX) {
      ajout({ code: 'longevite', gravite: 'doute', personId: personne.id,
        message: `${v.name} aurait vécu ${duree} ans` })
    }

    if (ancetreDeLuiMeme(state, personne.id)) {
      ajout({ code: 'filiation-circulaire', gravite: 'erreur', personId: personne.id,
        message: `${v.name} est son propre ancêtre` })
      continue // les contrôles de filiation qui suivent boucleraient
    }

    // Rapport aux parents, par le rôle porté dans la naissance — c'est lui qui
    // dit s'il s'agit du père ou de la mère, pas le champ `sex`.
    const naissance = state.events.find(e => e.type === 'naissance' && e.parts.some(p => p[0] === personne.id && p[1] === 'enfant'))
    if (naissance && v.birth) {
      for (const [parentId, role] of naissance.parts.filter(p => p[1] === 'père' || p[1] === 'mère')) {
        const parent = datedPerson(personById(state, parentId), vitals)
        if (!parent) continue

        const age = parent.birth ? ecartAnnees(parent.birth, v.birth) : null
        if (age != null && age < AGE_PARENT_MIN) {
          ajout({ code: 'parent-trop-jeune', gravite: 'erreur', personId: parentId, eventId: naissance.id,
            message: age < 0
              ? `${parent.name} est né·e après son enfant ${v.name}`
              : `${parent.name} aurait eu ${age} ans à la naissance de ${v.name}` })
        }

        if (parent.death) {
          const posthume = ecartAnnees(parent.death, v.birth)
          const trop = role === 'mère'
            ? surementApres(v.birth, parent.death)
            : posthume != null && posthume > TOLERANCE_POSTHUME_ANS
          if (trop) {
            ajout({ code: 'naissance-posthume', gravite: 'erreur', personId: parentId, eventId: naissance.id,
              message: `${v.name} naît (${v.birth}) après le décès de ${role === 'mère' ? 'sa mère' : 'son père'} ${parent.name} (${parent.death})` })
          }
        }
      }
    }
  }

  for (const e of state.events) {
    if (!eventLinks(e.type, e.parts.map(p => p[1]))) {
      ajout({ code: 'roles-sans-effet', gravite: 'doute', eventId: e.id,
        message: `« ${e.title} » n'apparaît pas dans l'arbre : rôles à compléter` })
    }
    if (!e.date) continue
    for (const [id, role] of e.parts) {
      const v = datedPerson(personById(state, id), vitals)
      if (!v) continue
      // Un père nommé dans une naissance n'y « participe » pas : il peut être
      // mort avant. Ce cas relève du contrôle de naissance posthume, qui sait
      // le tolérer — l'inclure ici produirait un doublon fautif.
      if (e.type === 'naissance' && (role === 'père' || role === 'mère')) continue
      // Le décès lui-même a évidemment lieu après la vie : on l'excepte.
      if (v.death && e.type !== 'décès' && surementApres(e.date, v.death)) {
        ajout({ code: 'evenement-apres-deces', gravite: 'erreur', personId: id, eventId: e.id,
          message: `${v.name} participe à « ${e.title} » (${e.date}) après son décès (${v.death})` })
      }
      // La naissance date la personne : elle ne peut pas lui être antérieure.
      if (v.birth && e.type !== 'naissance' && surementApres(v.birth, e.date)) {
        ajout({ code: 'evenement-avant-naissance', gravite: 'erreur', personId: id, eventId: e.id,
          message: `${v.name} participe à « ${e.title} » (${e.date}) avant sa naissance (${v.birth})` })
      }
    }
  }

  return out
}

// Insertion ou mise à jour en place : un événement modifié ne doit jamais
// produire de doublon.
export function upsertEvent(events, ev) {
  return events.some(e => e.id === ev.id)
    ? events.map(e => e.id === ev.id ? ev : e)
    : events.concat([ev])
}

// Suppression d'une personne : on la détache de ses événements et on retire
// ceux qui n'ont plus aucun participant. Les autres fiches sont intactes —
// les liens reposent sur les identifiants, jamais sur les noms.
export function detachPerson(state, id) {
  const events = state.events
    .map(e => ({ ...e, parts: e.parts.filter(x => x[0] !== id) }))
    .filter(e => e.parts.length)
  return { people: state.people.filter(p => p.id !== id), events }
}
