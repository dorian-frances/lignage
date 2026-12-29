// Noms de famille : ils donnent leur couleur aux cartes et aux traits. Module
// pur — la couleur elle-même est choisie par la feuille de style (`--f1`…).

import { naissanceDe, personById } from './model.js'

export const NB_COULEURS = 8
const PARTICULES = new Set(['de', 'du', 'des', 'la', 'le', "d'", 'von', 'van', 'di', 'del', 'della'])

const normaliser = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
const estCapitales = (m) => /[A-ZÀ-Ý?]/.test(m) && m === m.toUpperCase()

// Sépare prénoms et nom. L'usage généalogique met le nom en capitales : quand
// c'est le cas, il fait foi. Sinon c'est le dernier mot, avec ses particules.
export function decouperNom(complet) {
  const mots = (complet || '').trim().split(/\s+/).filter(Boolean)
  if (mots.length < 2) return { prenoms: mots.join(' '), nom: '' }
  let i = mots.findIndex((m, k) => k > 0 && estCapitales(m))
  if (i < 0) i = mots.length - 1
  while (i > 1 && PARTICULES.has(mots[i - 1])) i--
  return { prenoms: mots.slice(0, i).join(' '), nom: mots.slice(i).join(' ') }
}

// Nom de naissance d'une personne. Une fiche peut porter plusieurs noms
// (« THIEBAUGEORGES/FRANCES », « Hoizey-Cangioloni ») : c'est la filiation qui
// tranche, le nom du père d'abord, celui de la mère sinon. Sans parents connus,
// le premier nom écrit l'emporte. « ? » signifie : nom de naissance inconnu.
//
// `connus` retient les réponses : chacun ne remonte sa lignée qu'une fois, et une
// filiation circulaire s'arrête d'elle-même.
export function nomDeNaissance(state, id, connus = new Map()) {
  if (connus.has(id)) return connus.get(id)
  connus.set(id, null)
  const nom = chercherNom(state, id, connus)
  connus.set(id, nom)
  return nom
}

function chercherNom(state, id, connus) {
  const p = personById(state, id)
  if (!p) return null
  const { nom } = decouperNom(p.name)
  const parts = nom.split('/').map(n => n.trim()).filter(Boolean)
  const candidats = [...parts, ...parts.flatMap(n => n.split('-'))]
  if (candidats.length > 1) {
    const n = naissanceDe(state, id)
    for (const role of ['père', 'mère']) {
      const parent = n && (n.parts.find(x => x[1] === role) || [])[0]
      const cle = parent && normaliser(nomDeNaissance(state, parent, connus))
      // À l'espagnole, le nom du père ouvre celui de l'enfant : « PINA SAN JUAN »
      // est un PINA.
      const trouve = cle && (candidats.find(c => normaliser(c) === cle) || (normaliser(nom).startsWith(cle + ' ') && nomDeNaissance(state, parent, connus)))
      if (trouve) return trouve
    }
  }
  return !parts.length || parts[0] === '?' ? null : parts[0]
}

// Une couleur par nom porté par au moins deux personnes ; les autres restent
// neutres, sinon chaque pièce rapportée aurait la sienne. La teinte se déduit du
// nom lui-même : ajouter ou retirer quelqu'un ne repeint pas tout le tableau.
const teinte = (cle) => {
  let h = 1390
  for (const x of cle) h = Math.imul(h ^ x.charCodeAt(0), 2424870) >>> 0
  return ((h >>> 13) % NB_COULEURS) + 1
}

export function familles(state) {
  const groupes = new Map()
  const nomDe = {}, connus = new Map()
  for (const p of state.people) {
    const nom = nomDeNaissance(state, p.id, connus)
    nomDe[p.id] = nom
    const cle = normaliser(nom)
    if (!cle) continue
    const g = groupes.get(cle) || { cle, nom, membres: [] }
    g.membres.push(p.id)
    groupes.set(cle, g)
  }
  const liste = [...groupes.values()].filter(g => g.membres.length > 1)
  const prises = new Set()
  for (const g of liste) {
    let c = teinte(g.cle)
    if (prises.size < NB_COULEURS) while (prises.has(c)) c = (c % NB_COULEURS) + 1
    prises.add(c)
    g.couleur = c
  }
  const couleurDe = {}
  for (const g of liste) for (const id of g.membres) couleurDe[id] = g.couleur
  return { liste, couleurDe, nomDe }
}

// Les familles d'aujourd'hui d'abord : celles dont un membre est né le plus
// récemment. `vitals` porte les naissances déduites des événements.
export function parActualite(liste, vitals) {
  const derniere = (f) => f.membres.reduce((m, id) => { const b = (vitals[id] || {}).birth || ''; return b > m ? b : m }, '')
  const cle = new Map(liste.map(f => [f, derniere(f)]))
  return [...liste].sort((a, b) => cle.get(b).localeCompare(cle.get(a)) || b.membres.length - a.membres.length)
}
