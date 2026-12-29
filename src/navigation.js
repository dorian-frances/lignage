// Déplacement au clavier sur le tableau : haut et bas suivent la filiation,
// gauche et droite la rangée. Module pur.

import { parentsOf, childrenOf, partnersOf } from './model.js'

const plusProche = (ids, pos, id) => ids
  .filter(i => pos[i] && i !== id)
  .sort((a, b) => Math.abs(pos[a].x - pos[id].x) - Math.abs(pos[b].x - pos[id].x))[0] || null

// `venu` : la personne que l'on vient de quitter. Si elle est dans la direction
// demandée, on y retourne.
export function voisin(state, pos, id, sens, venu = null) {
  if (!pos[id]) return Object.keys(pos)[0] || null
  const vers = (ids) => ids.includes(venu) && pos[venu] ? venu : plusProche(ids, pos, id)
  if (sens === 'haut') return vers(parentsOf(state, id))
  if (sens === 'bas') {
    const enfants = childrenOf(state, id)
    // Rien sous cette personne, mais peut-être sous son union.
    return vers(enfants.length ? enfants : partnersOf(state, id).flatMap(p => childrenOf(state, p)))
  }
  const s = sens === 'droite' ? 1 : -1
  return plusProche(Object.keys(pos).filter(i => pos[i].y === pos[id].y && (pos[i].x - pos[id].x) * s > 0), pos, id)
}
