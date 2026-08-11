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
