// Voisinage d'une entité : le graphe des liens à N pas, exploré en largeur.
// Module pur — ni Preact ni DOM.
//
// Le graphe est celui du modèle lui-même : une personne tient à un événement,
// un événement tient à un lieu. C'est ce qui rend le voisinage lisible depuis
// n'importe quelle entité, et surtout ce qui montre *pourquoi* deux personnes
// sont liées — l'événement figure entre elles, nommé.
//
// La profondeur se compte en sauts d'une personne à l'autre, non en arêtes :
// un pas mène aux parents, deux à la fratrie et aux grands-parents. Compter les
// arêtes mettrait la fratrie à quatre, et la rendrait inatteignable.
//
// Un lieu est une feuille : on l'affiche, on ne le traverse pas. C'est un
// carrefour — Lyon touche presque tous les événements — et le franchir ferait
// exploser le voisinage sans rien apprendre : deux personnes ne sont pas liées
// par le fait d'avoir toutes deux vécu à Lyon.

export const PROFONDEURS = [1, 2, 3]
// Un saut suffit à peupler le cadre : dans une famille, deux sauts atteignent
// déjà presque tout le monde. La profondeur 2 reste offerte, pas imposée.
export const PROFONDEUR_DEFAUT = 1

// Au-delà, le dessin cesse d'être lisible : on s'arrête et on le dit.
export const NOEUDS_MAX = 48

export const cle = (kind, id) => kind + ':' + id
const separer = (k) => { const i = k.indexOf(':'); return { kind: k.slice(0, i), id: k.slice(i + 1) } }

// Liste d'adjacence sur les trois entités, construite une fois par appel.
function adjacence(state) {
  const adj = {}
  const relier = (a, b, label) => {
    (adj[a] = adj[a] || []).push({ vers: b, label })
    ;(adj[b] = adj[b] || []).push({ vers: a, label })
  }
  for (const e of state.events) {
    const ke = cle('event', e.id)
    for (const [personId, role] of e.parts) relier(cle('person', personId), ke, role)
    if (e.place) relier(ke, cle('place', e.place), null)
  }
  return adj
}

function nommer(state, kind, id) {
  if (kind === 'person') return (state.people.find(p => p.id === id) || {}).name || id
  if (kind === 'place') return (state.places.find(p => p.id === id) || {}).name || id
  return (state.events.find(e => e.id === id) || {}).title || id
}

// Parcours en largeur depuis `depart`. Renvoie les nœuds avec leur distance et
// les arêtes internes au voisinage retenu.
export function voisinage(state, depart, profondeur = PROFONDEUR_DEFAUT) {
  const racine = cle(depart.kind, depart.id)
  const adj = adjacence(state)

  // Deux arêtes par saut : personne → événement → personne.
  const bruts = profondeur * 2
  const distances = { [racine]: 0 }
  let file = [racine]
  let tronque = false

  for (let d = 1; d <= bruts && file.length; d++) {
    const suivante = []
    for (const k of file) {
      if (k.startsWith('place:') && k !== racine) continue
      for (const { vers } of adj[k] || []) {
        if (distances[vers] !== undefined) continue
        if (Object.keys(distances).length >= NOEUDS_MAX) { tronque = true; continue }
        distances[vers] = d
        suivante.push(vers)
      }
    }
    file = suivante
  }

  const retenus = new Set(Object.keys(distances))
  const noeuds = [...retenus].map(k => {
    const { kind, id } = separer(k)
    // `anneau` est la distance en sauts : les événements tombent sur les
    // demis, ce qui les place naturellement *entre* deux cercles de personnes.
    return { cle: k, kind, id, name: nommer(state, kind, id), distance: distances[k], anneau: distances[k] / 2 }
  }).sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name, 'fr'))

  // Une arête n'est gardée que si ses deux extrémités le sont ; on la note une
  // seule fois, dans un ordre stable.
  const vues = new Set()
  const aretes = []
  for (const k of retenus) {
    for (const { vers, label } of adj[k] || []) {
      if (!retenus.has(vers)) continue
      const paire = k < vers ? k + '|' + vers : vers + '|' + k
      if (vues.has(paire)) continue
      vues.add(paire)
      aretes.push({ a: paire.split('|')[0], b: paire.split('|')[1], label })
    }
  }

  return { racine, noeuds, aretes, tronque }
}

// Disposition en anneaux : la distance devient un rayon, ce qui rend la
// profondeur lisible sans légende. À l'intérieur d'un anneau, chaque nœud est
// tiré vers l'angle moyen de ses voisins déjà placés — le même barycentre que
// dans l'arbre, et pour la même raison : éviter les croisements.
export function disposerVoisinage({ racine, noeuds, aretes }, { pas = 108, largeurDe = () => 90, hauteurDe = () => 26 } = {}) {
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
    // Angle souhaité : moyenne de ceux des voisins de l'anneau précédent.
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
    const rayon = Math.max(pas * (d / 2), besoin, dernierRayon + hauteurDe() + 30)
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
