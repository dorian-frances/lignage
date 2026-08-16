// Disposition en champ libre : aucune rangée imposée, les liens seuls décident
// où chacun se place. Module pur — ni Preact ni DOM.
//
// Là où la vue hiérarchique répond à « qui descend de qui », celle-ci répond à
// « comment la famille tient-elle ensemble » : les branches se séparent d'
// elles-mêmes, et les personnes par qui l'arbre tient — les points
// d'articulation — deviennent visibles.

import { parentsOf, partnersOf } from './model.js'

// Le graphe structurel ne retient que filiation et union. On écarte
// délibérément la fratrie : deux frères sont reliés *par* leurs parents, et
// ajouter l'arête directe masquerait justement le rôle de ces parents.
export function aretesFamille(state) {
  const vues = new Set()
  const out = []
  const relier = (a, b, nature) => {
    const c = a < b ? a + '|' + b : b + '|' + a
    if (vues.has(c)) return
    vues.add(c)
    out.push({ a, b, nature })
  }
  for (const p of state.people) {
    parentsOf(state, p.id).forEach(par => relier(par, p.id, 'filiation'))
    partnersOf(state, p.id).forEach(u => relier(p.id, u, 'union'))
  }
  return out
}

// Points d'articulation (Tarjan) : les sommets dont le retrait couperait le
// graphe en morceaux. Sur un arbre généalogique, ce sont les personnes par
// lesquelles deux familles se rejoignent.
export function pointsArticulation(ids, aretes) {
  const adj = {}
  ids.forEach(id => { adj[id] = [] })
  for (const { a, b } of aretes) {
    if (!adj[a] || !adj[b]) continue
    adj[a].push(b)
    adj[b].push(a)
  }

  const num = {}, bas = {}, articulations = new Set()
  let compteur = 0

  // Parcours itératif : une lignée très profonde ferait déborder la pile.
  for (const depart of ids) {
    if (num[depart] !== undefined) continue
    let racineEnfants = 0
    const pile = [{ id: depart, parent: null, i: 0 }]
    num[depart] = bas[depart] = compteur++

    while (pile.length) {
      const haut = pile[pile.length - 1]
      if (haut.i < adj[haut.id].length) {
        const v = adj[haut.id][haut.i++]
        if (v === haut.parent) continue
        if (num[v] === undefined) {
          num[v] = bas[v] = compteur++
          if (haut.id === depart) racineEnfants++
          pile.push({ id: v, parent: haut.id, i: 0 })
        } else {
          bas[haut.id] = Math.min(bas[haut.id], num[v])
        }
      } else {
        pile.pop()
        const parent = haut.parent
        if (parent !== null) {
          bas[parent] = Math.min(bas[parent], bas[haut.id])
          // Une racine ne s'articule que si elle a plusieurs sous-arbres.
          if (parent !== depart && bas[haut.id] >= num[parent]) articulations.add(parent)
        }
      }
    }
    if (racineEnfants > 1) articulations.add(depart)
  }
  return articulations
}

// ---- cadrage ----
//
// Le dessin est mis à l'échelle de son cadre : plus la famille grandit, plus
// les noms rétrécissent. Zoom et déplacement agissent sur le rectangle observé
// (le `viewBox` du SVG) plutôt que sur les positions, qui restent celles de la
// simulation.

export const ZOOM_MIN = 0.35   // on ne dézoome guère au-delà du cadrage complet
export const ZOOM_MAX = 14

// Zoome autour d'un point, qui ne doit pas bouger sous le curseur — c'est ce
// qui distingue un zoom d'un simple changement d'échelle.
export function zoomer(cadre, point, facteur, base) {
  const vise = cadre.w * facteur
  const l = Math.min(Math.max(vise, base.w / ZOOM_MAX), base.w / ZOOM_MIN)
  const reel = l / cadre.w
  const h = cadre.h * reel
  return {
    x: point.x - (point.x - cadre.x) * reel,
    y: point.y - (point.y - cadre.y) * reel,
    w: l, h
  }
}

// Convertit un point de l'écran vers le repère du dessin, en tenant compte du
// letterboxing de `xMidYMid meet` — sans quoi le zoom dérive dès que les
// proportions du cadre et du rectangle observé diffèrent.
export function versRepere(cadre, rect, clientX, clientY) {
  const echelle = Math.min(rect.width / cadre.w, rect.height / cadre.h)
  const margeX = (rect.width - cadre.w * echelle) / 2
  const margeY = (rect.height - cadre.h * echelle) / 2
  return {
    x: cadre.x + (clientX - rect.left - margeX) / echelle,
    y: cadre.y + (clientY - rect.top - margeY) / echelle,
    echelle
  }
}

// Simulation de forces (Fruchterman-Reingold). Déterministe : les positions de
// départ suivent une spirale d'angle d'or plutôt qu'un tirage au sort, et la
// même famille produit toujours le même dessin.
export function layoutChampLibre(people, aretes, { largeur = 980, hauteur = 560, iterations, serrage = 0.72 } = {}) {
  const ids = people.map(p => p.id)
  const n = ids.length
  if (!n) return { pos: {}, largeur, hauteur, articulations: new Set() }

  // Le coût est quadratique : on allège les passes sur les grandes familles.
  const passes = iterations ?? (n <= 120 ? 300 : 120)
  // `k` est la longueur d'arête visée. Le serrage la ramène près de la largeur
  // d'une carte : sans lui le dessin s'étale bien au-delà du cadre, qui le
  // réduit alors de moitié et rend les noms illisibles.
  const k = Math.sqrt((largeur * hauteur) / n) * serrage

  const pos = {}
  ids.forEach((id, i) => {
    // Spirale de phyllotaxie : aucune symétrie parfaite, donc aucun équilibre
    // instable où les forces s'annuleraient et bloqueraient le dessin.
    const angle = i * 2.399963229728653
    const rayon = (Math.min(largeur, hauteur) / 3) * Math.sqrt((i + 1) / n)
    pos[id] = { x: Math.cos(angle) * rayon, y: Math.sin(angle) * rayon }
  })

  let t = largeur / 10
  const refroidissement = t / (passes + 1)

  for (let p = 0; p < passes; p++) {
    const dep = {}
    ids.forEach(id => { dep[id] = { x: 0, y: 0 } })

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = ids[i], b = ids[j]
        const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y
        const d = Math.hypot(dx, dy) || 0.01
        const f = (k * k) / d
        dep[a].x += (dx / d) * f; dep[a].y += (dy / d) * f
        dep[b].x -= (dx / d) * f; dep[b].y -= (dy / d) * f
      }
    }

    for (const { a, b } of aretes) {
      if (!pos[a] || !pos[b]) continue
      const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y
      const d = Math.hypot(dx, dy) || 0.01
      const f = (d * d) / k
      dep[a].x -= (dx / d) * f; dep[a].y -= (dy / d) * f
      dep[b].x += (dx / d) * f; dep[b].y += (dy / d) * f
    }

    for (const id of ids) {
      const d = Math.hypot(dep[id].x, dep[id].y) || 0.01
      pos[id].x += (dep[id].x / d) * Math.min(d, t)
      pos[id].y += (dep[id].y / d) * Math.min(d, t)
    }
    t -= refroidissement
  }

  return { pos, articulations: pointsArticulation(ids, aretes) }
}
