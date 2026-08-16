// Voisinage d'une entité : les personnes qui l'entourent, à N degrés.
// Module pur — ni Preact ni DOM.
//
// Le graphe ne montre que des personnes et la nature de leur lien : parent,
// enfant, fratrie, union. Les événements le rendaient touffu alors qu'on
// cherche d'abord à lire une parenté — ils restent la source du calcul, jamais
// du dessin.
//
// La profondeur se compte donc en degrés de parenté : un pas mène aux parents,
// aux enfants et à la fratrie ; deux, aux grands-parents, petits-enfants,
// oncles et neveux.

import { parentsOf, childrenOf, siblingsOf, partnersOf } from './model.js'

export const PROFONDEURS = [1, 2, 3]
export const PROFONDEUR_DEFAUT = 1

// Au-delà, le dessin cesse d'être lisible : on s'arrête et on le dit.
export const NOEUDS_MAX = 40

// Liens d'une personne vers d'autres personnes, chacun nommé. Le premier trouvé
// l'emporte : un lien de parenté prime sur une union avec la même personne.
export function liensDe(state, id) {
  const vus = new Set()
  const out = []
  const pousser = (vers, relation) => {
    if (vers === id || vus.has(vers)) return
    vus.add(vers)
    out.push({ vers, relation })
  }
  parentsOf(state, id).forEach(x => pousser(x, 'parent'))
  childrenOf(state, id).forEach(x => pousser(x, 'enfant'))
  siblingsOf(state, id).forEach(x => pousser(x, 'fratrie'))
  // « union » plutôt que « conjoint » : deux parents d'un même enfant comptent,
  // mariés ou non, et une union peut s'être défaite.
  partnersOf(state, id).forEach(x => pousser(x, 'union'))
  return out
}

// Depuis un événement ou un lieu, le premier pas donne les personnes
// concernées ; ensuite le parcours suit la parenté comme partout ailleurs.
function amorce(state, depart) {
  if (depart.kind === 'person') return null
  if (depart.kind === 'event') {
    const e = state.events.find(x => x.id === depart.id)
    return e ? e.parts.map(([id, role]) => ({ vers: id, relation: role })) : []
  }
  const out = []
  const vus = new Set()
  for (const e of state.events.filter(x => x.place === depart.id)) {
    for (const [id] of e.parts) {
      if (vus.has(id)) continue
      vus.add(id)
      out.push({ vers: id, relation: e.type })
    }
  }
  return out
}

export function voisinage(state, depart, profondeur = PROFONDEUR_DEFAUT) {
  const racine = depart.id
  const noeuds = [{ cle: racine, kind: depart.kind, id: racine, name: nommer(state, depart), distance: 0, relation: null }]
  const connus = new Set(depart.kind === 'person' ? [racine] : [])
  const aretes = []
  let tronque = false

  const relier = (a, b, relation) => {
    if (!aretes.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a))) aretes.push({ a, b, relation })
  }

  const ajouter = (depuis, { vers, relation }, distance) => {
    if (connus.has(vers)) {
      // La personne est déjà placée, mais le lien existe : on garde l'arête,
      // sans quoi le dessin tairait une parenté réelle.
      relier(depuis, vers, relation)
      return null
    }
    if (noeuds.length >= NOEUDS_MAX) { tronque = true; return null }
    connus.add(vers)
    const p = state.people.find(x => x.id === vers)
    noeuds.push({ cle: vers, kind: 'person', id: vers, name: (p || {}).name || vers, distance, relation })
    relier(depuis, vers, relation)
    return vers
  }

  const premiers = amorce(state, depart)
  // Depuis un événement ou un lieu, atteindre les personnes consomme un pas :
  // la profondeur demandée s'applique ensuite, à partir d'elles.
  const decalage = premiers ? 1 : 0
  let file = premiers
    ? premiers.map(l => ajouter(racine, l, 1)).filter(Boolean)
    : [racine]

  for (let d = decalage + 1; d <= profondeur + decalage && file.length; d++) {
    const suivante = []
    for (const id of file) {
      for (const lien of liensDe(state, id)) {
        const ajoute = ajouter(id, lien, d)
        if (ajoute) suivante.push(ajoute)
      }
    }
    file = suivante
  }

  // Les personnes du dernier anneau ne sont jamais développées : sans cette
  // passe, un lien entre deux d'entre elles — l'union des parents, par exemple —
  // resterait invisible alors que les deux sont là.
  const places = noeuds.filter(n => n.kind === 'person').map(n => n.id)
  const affichees = new Set(places)
  for (const id of places) {
    for (const { vers, relation } of liensDe(state, id)) {
      if (affichees.has(vers)) relier(id, vers, relation)
    }
  }

  return { racine, noeuds, aretes, tronque }
}

function nommer(state, { kind, id }) {
  if (kind === 'person') return (state.people.find(p => p.id === id) || {}).name || id
  if (kind === 'place') return (state.places.find(p => p.id === id) || {}).name || id
  return (state.events.find(e => e.id === id) || {}).title || id
}

// Disposition en anneaux : la distance devient un rayon, ce qui rend la
// profondeur lisible sans légende. À l'intérieur d'un anneau, chaque nœud est
// tiré vers l'angle moyen de ses voisins déjà placés — le même barycentre que
// dans l'arbre, et pour la même raison : éviter les croisements.
export function disposerVoisinage({ racine, noeuds, aretes }, { pas = 132, largeurDe = () => 90, hauteurDe = () => 30 } = {}) {
  const angles = { [racine]: 0 }
  const pos = { [racine]: { x: 0, y: 0, distance: 0 } }
  const voisinsDe = {}
  for (const { a, b } of aretes) {
    (voisinsDe[a] = voisinsDe[a] || []).push(b)
    ;(voisinsDe[b] = voisinsDe[b] || []).push(a)
  }

  const parDistance = {}
  for (const n of noeuds) {
    if (n.distance === 0) continue
    ;(parDistance[n.distance] = parDistance[n.distance] || []).push(n)
  }

  let dernierRayon = 30
  for (const d of Object.keys(parDistance).map(Number).sort((a, b) => a - b)) {
    const anneau = parDistance[d]
    const souhait = anneau.map(n => {
      const refs = (voisinsDe[n.cle] || []).map(v => angles[v]).filter(a => a !== undefined)
      return { n, a: refs.length ? moyenneAngulaire(refs) : null }
    })
    const ancres = souhait.filter(s => s.a !== null).sort((x, y) => x.a - y.a)
    const libres = souhait.filter(s => s.a === null)
    const ordre = [...ancres, ...libres].map(s => s.n)

    // L'anneau se dilate jusqu'à contenir ses cartes : sa circonférence doit
    // valoir au moins la somme de leurs largeurs. Sans quoi six libellés longs
    // se chevauchent sur un cercle calculé pour six points.
    const besoin = ordre.reduce((t, n) => t + largeurDe(n) + 18, 0) / (2 * Math.PI)
    // Monotone : un anneau ne peut jamais passer devant le précédent.
    const rayon = Math.max(pas * d, besoin, dernierRayon + hauteurDe() + 30)
    dernierRayon = rayon

    ordre.forEach((n, i) => {
      const a = (-Math.PI / 2) + (i * 2 * Math.PI / ordre.length)
      angles[n.cle] = a
      pos[n.cle] = { x: Math.cos(a) * rayon, y: Math.sin(a) * rayon, distance: d }
    })
  }
  return pos
}

// Moyenne d'angles : la moyenne arithmétique ferait n'importe quoi de part et
// d'autre de π (350° et 10° donneraient 180°).
function moyenneAngulaire(angles) {
  const x = angles.reduce((s, a) => s + Math.cos(a), 0)
  const y = angles.reduce((s, a) => s + Math.sin(a), 0)
  return Math.atan2(y / angles.length, x / angles.length)
}
