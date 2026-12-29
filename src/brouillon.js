// Le brouillon d'un événement : ce que l'on remplit dans la phrase du composeur.
// Module pur. Rien n'est créé tant qu'on n'enregistre pas — ni personne ni lieu
// orphelin si l'on renonce — et le tableau peut dessiner le résultat à l'avance.

import { PLACES, slug, lireDate, de, dateLongue, eventLinks } from './util.js'
import { personById, placeById, naissanceDe, decesDe, partnersOf, spousesOf, sexeDe, upsertEvent } from './model.js'

const REQUISES = { naissance: ['enfant'], mariage: ['époux', 'épouse'], décès: ['défunt'] }

const nouvelId = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const existant = (state, id) => { const p = personById(state, id); return p ? { id, nom: p.name } : null }

export const personneNouvelle = (nom) => ({ id: slug(nom), nom: nom.trim(), nouveau: true })

function vierge(type) {
  const places = Object.fromEntries((PLACES[type] || []).map(r => [r, null]))
  return { id: nouvelId(), existe: false, type, places, autres: [], date: '', lieu: '', titre: '', note: '', source: '' }
}

// Rouvre un événement. Un rôle inattendu, ou tenu par deux personnes, va dans
// `autres` : tout ce qui était rattaché le reste.
export function brouillonDepuis(state, e) {
  const d = { ...vierge(e.type), id: e.id, existe: true, date: dateLongue(e.date), titre: e.title || '', note: e.note || '', source: e.source || '' }
  d.lieu = (placeById(state, e.place) || {}).name || ''
  for (const [id, role] of e.parts) {
    const p = existant(state, id) || { id, nom: '?' }
    if (role in d.places && !d.places[role]) d.places[role] = p
    else d.autres.push({ ...p, role })
  }
  return d
}

// Prépare l'événement le plus probable à partir de la personne sélectionnée.
// `focus` est la première place à remplir.
export function preparer(state, intention, selId) {
  const sel = selId ? existant(state, selId) : null
  const sexe = sel && sexeDe(state, selId)
  const conjoints = sel ? partnersOf(state, selId) : []

  if (intention === 'parents' && sel) {
    const n = naissanceDe(state, selId)
    const d = n ? brouillonDepuis(state, n) : vierge('naissance')
    d.places.enfant = sel
    return { ...d, focus: d.places['père'] ? 'mère' : 'père' }
  }
  if (intention === 'enfant' && sel) {
    const d = vierge('naissance')
    const role = sexe === 'f' ? 'mère' : 'père'
    d.places[role] = sel
    // Un seul partenaire connu : l'autre parent est probablement lui.
    if (conjoints.length === 1) d.places[role === 'père' ? 'mère' : 'père'] = existant(state, conjoints[0])
    return { ...d, focus: 'enfant' }
  }
  if (intention === 'mariage') {
    const d = vierge('mariage')
    if (!sel) return { ...d, focus: 'époux' }
    const role = sexe === 'f' ? 'épouse' : 'époux', autre = role === 'époux' ? 'épouse' : 'époux'
    d.places[role] = sel
    const maries = spousesOf(state, selId)
    const libres = conjoints.filter(c => !maries.includes(c))
    if (libres.length === 1) d.places[autre] = existant(state, libres[0])
    return { ...d, focus: d.places[autre] ? 'date' : autre }
  }
  if (intention === 'décès') {
    const deja = sel && decesDe(state, selId)
    if (deja) return { ...brouillonDepuis(state, deja), focus: 'date' }
    const d = vierge('décès')
    d.places['défunt'] = sel
    return { ...d, focus: sel ? 'date' : 'défunt' }
  }
  const d = vierge('naissance')
  if (sel && !naissanceDe(state, selId)) { d.places.enfant = sel; return { ...d, focus: 'date' } }
  return { ...d, focus: 'enfant' }
}

// Occupe une place. On ne naît et ne meurt qu'une fois : si la personne a déjà
// cet événement, on le rouvre au lieu d'en créer un second, en gardant ce qui
// venait d'être saisi là où il était muet.
export function occuper(state, d, role, personne) {
  const suite = { ...d, places: { ...d.places, [role]: personne }, reprise: false }
  if (d.existe || !personne || personne.nouveau) return suite
  const deja = role === 'enfant' ? naissanceDe(state, personne.id) : role === 'défunt' ? decesDe(state, personne.id) : null
  if (!deja) return suite
  const r = brouillonDepuis(state, deja)
  for (const k of ['date', 'lieu', 'note', 'source']) r[k] = r[k] || d[k]
  for (const k of Object.keys(r.places)) r.places[k] = r.places[k] || d.places[k]
  return { ...r, focus: d.focus, reprise: true }
}

const participants = (d) => [
  ...Object.entries(d.places).filter(([, p]) => p).map(([role, p]) => ({ ...p, role })),
  ...d.autres
]

export function titreAuto(d) {
  const nom = (r) => (d.places[r] || {}).nom
  if (d.type === 'naissance' && nom('enfant')) return 'Naissance ' + de(nom('enfant'))
  if (d.type === 'décès' && nom('défunt')) return 'Décès ' + de(nom('défunt'))
  if (d.type === 'mariage' && nom('époux') && nom('épouse')) return `Mariage ${de(nom('époux'))} et ${de(nom('épouse'))}`
  return d.type.charAt(0).toUpperCase() + d.type.slice(1)
}

// Ce qui empêche d'enregistrer, dit à la personne qui saisit. `null` si rien.
export function obstacle(d) {
  const ps = participants(d)
  if (lireDate(d.date) === null) return 'Date non reconnue. Essaie « 25 août 1922 », « 25/08/1922 » ou « 1922 ».'
  if (new Set(ps.map(p => p.id)).size < ps.length) return 'La même personne occupe deux places.'
  if (!ps.length) return 'Il manque une personne.'
  // Un événement ancien peut porter d'autres rôles : on ne bloque que ce qui
  // ne serait relié à rien.
  const manque = (REQUISES[d.type] || []).filter(r => !d.places[r])
  if (manque.length && (!d.existe || !eventLinks(d.type, ps.map(p => p.role)))) {
    return 'Il manque ' + manque.map(r => ({ enfant: "l'enfant", époux: "l'époux", épouse: "l'épouse", défunt: 'la personne décédée' })[r]).join(' et ') + '.'
  }
  return null
}

// L'état du tableau une fois le brouillon enregistré. Une seule opération, donc
// un seul enregistrement et une seule annulation.
export function appliquer(state, d) {
  const ps = participants(d)
  const people = state.people.concat(ps.filter(p => p.nouveau && !personById(state, p.id))
    .map(p => ({ id: p.id, name: p.nom, sex: null, birth: null, bp: null, death: null, dp: null, job: null })))
  const nomLieu = d.lieu.trim()
  let lieu = nomLieu ? state.places.find(l => l.name.toLowerCase() === nomLieu.toLowerCase()) : null
  let places = state.places
  if (nomLieu && !lieu) {
    lieu = { id: slug(nomLieu), name: nomLieu, region: '' }
    places = places.concat([lieu])
  }
  const ancien = state.events.find(e => e.id === d.id)
  const ev = {
    ...ancien, id: d.id, type: d.type, date: lireDate(d.date) || '', place: lieu ? lieu.id : null,
    title: d.titre.trim() || titreAuto(d), note: d.note.trim(), source: d.source.trim(),
    parts: ps.map(p => [p.id, p.role])
  }
  return { people, places, events: upsertEvent(state.events, ev) }
}

// La date telle que comprise, à montrer sous le champ : « 25 août 1922 ».
// rien si c'est déjà ce qui est écrit.
export const dateComprise = (texte) => { const d = dateLongue(lireDate(texte)); return d === (texte || '').trim() ? '' : d }
