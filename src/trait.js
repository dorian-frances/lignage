// Tracé à main levée, par rough.js. La graine vient de l'identifiant de
// l'événement : un trait garde sa main d'un rendu à l'autre au lieu de trembler.

import rough from 'roughjs'
import { NODE_W, NODE_H } from './tree.js'

const gen = rough.generator()
const graine = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 100000) + 1 }
const n = (v) => Math.round(v * 10) / 10

export const tracer = (d, cle, options = {}) => {
  const o = { roughness: 1.1, bowing: 1.4, ...options, seed: graine(cle) }
  return gen.path(d, o).sets.map(s => gen.opsToPath(s, 1)).join(' ')
}

export const cheminUnion = (u) => u.arc
  ? `M${n(u.de.x)},${n(u.de.y)} C${n(u.de.x)},${n(u.haut)} ${n(u.vers.x)},${n(u.haut)} ${n(u.vers.x)},${n(u.vers.y)}`
  : `M${n(u.de.x)},${n(u.de.y)} L${n(u.vers.x)},${n(u.vers.y)}`

// Descente : une seule courbe. Le premier point de contrôle est bas, pour que
// le trait soit déjà sorti d'entre les cartes des parents quand il s'incurve.
export const cheminDescente = (l) => {
  const y0 = l.de.y + 3, y1 = l.vers.y - 3
  const h = y1 - (l.bas + 6)
  return `M${n(l.de.x)},${n(y0)} C${n(l.de.x)},${n(y1 - h * 0.12)} ${n(l.vers.x)},${n(y1 - h * 0.82)} ${n(l.vers.x)},${n(y1)}`
}

// Le cercle au feutre autour de la carte sélectionnée : une boucle qui dépasse
// son point de départ, comme on entoure un nom sur un vrai tableau.
export const boucle = (x, y, cle) => {
  const mx = 8, my = 12, w = NODE_W + 2 * mx, h = NODE_H + 2 * my, X = x - mx, Y = y - my, r = 30
  const h1 = (graine(cle) % 9) - 4
  return `M${X + w * 0.62},${Y - 5 + h1 / 2} C${X + w * 0.3},${Y - 7} ${X + r},${Y - 2} ${X + 6},${Y + r * 0.7} ` +
    `C${X - 7},${Y + h * 0.5} ${X - 3},${Y + h - 8} ${X + r},${Y + h + 2} C${X + w * 0.4},${Y + h + 8} ${X + w * 0.75},${Y + h + 6} ${X + w - 14},${Y + h - 3} ` +
    `C${X + w + 9},${Y + h - 16} ${X + w + 7},${Y + r} ${X + w - 6},${Y + 12} C${X + w - 24},${Y - 6} ${X + w * 0.7},${Y - 9 - h1} ${X + w * 0.5},${Y - 2 + h1}`
}
export const contourFantome = (x, y, cle) => tracer(
  `M${x + 12},${y} L${x + NODE_W - 12},${y} Q${x + NODE_W},${y} ${x + NODE_W},${y + 12} L${x + NODE_W},${y + NODE_H - 12} Q${x + NODE_W},${y + NODE_H} ${x + NODE_W - 12},${y + NODE_H} L${x + 12},${y + NODE_H} Q${x},${y + NODE_H} ${x},${y + NODE_H - 12} L${x},${y + 12} Q${x},${y} ${x + 12},${y}`, cle, { roughness: 1.4, disableMultiStroke: true })
