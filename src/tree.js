// Calcul de l'arbre : générations et positions dérivées des événements
// de type naissance (liens parents/enfant) et mariage (couples).

export const NODE_W = 180
export const NODE_H = 64
const GAP_COUPLE = 30
const GAP_UNIT = 90
const ROW_H = 150

// Ordonne un réseau de partenaires sur une ligne. Le cas qui compte : une
// personne ayant eu des enfants avec plusieurs partenaires doit être placée
// entre eux (Jocelyn — Carole — Guillaume). Sinon le trait de couple traverse
// la carte d'un tiers, et la descente vers l'enfant — qui part du milieu du
// couple — semble sortir de la mauvaise personne.
function ordonnerPartenaires(groupe, adj, byBirth) {
  if (groupe.length <= 2) return groupe.slice().sort(byBirth)
  const pivot = groupe.slice().sort((a, b) => adj[b].size - adj[a].size)[0]
  const autres = groupe.filter(n => n !== pivot).sort(byBirth)
  const moitie = Math.ceil(autres.length / 2)
  return [...autres.slice(0, moitie), pivot, ...autres.slice(moitie)]
}

export function layoutTree(people, { parentsOf, childrenOf, spousesOf }) {
  const ids = people.map(p => p.id)
  const byId = Object.fromEntries(people.map(p => [p.id, p]))

  // Génération : enfant ≥ parent + 1, conjoints alignés. Relaxation bornée.
  const gen = Object.fromEntries(ids.map(id => [id, 0]))
  for (let pass = 0; pass < 12; pass++) {
    let changed = false
    for (const id of ids) {
      for (const par of parentsOf(id)) {
        if (gen[par] !== undefined && gen[id] < gen[par] + 1) { gen[id] = gen[par] + 1; changed = true }
      }
      for (const sp of spousesOf(id)) {
        if (gen[sp] !== undefined && gen[id] < gen[sp]) { gen[id] = gen[sp]; changed = true }
      }
    }
    if (!changed) break
  }

  // Unités par génération : couples (même génération) côte à côte, sinon solo.
  const rows = {}
  for (const id of ids) (rows[gen[id]] = rows[gen[id]] || []).push(id)

  const pos = {}
  const genLevels = Object.keys(rows).map(Number).sort((a, b) => a - b)

  const byBirth = (a, b) => ((byId[a] || {}).birth || '9999') < ((byId[b] || {}).birth || '9999') ? -1 : 1

  for (const g of genLevels) {
    const inRow = new Set(rows[g])
    const adj = {}
    for (const id of rows[g]) adj[id] = new Set(spousesOf(id).filter(s => inRow.has(s)))

    // Une unité regroupe tout un réseau de partenaires, pas seulement un couple :
    // quelqu'un peut avoir eu des enfants avec plusieurs personnes, et toutes
    // doivent rester voisines (cf. ordonnerPartenaires).
    const placed = new Set()
    const units = []
    for (const id of rows[g].slice().sort(byBirth)) {
      if (placed.has(id)) continue
      const groupe = []
      const pile = [id]
      while (pile.length) {
        const n = pile.pop()
        if (placed.has(n)) continue
        placed.add(n)
        groupe.push(n)
        for (const s of adj[n]) if (!placed.has(s)) pile.push(s)
      }
      units.push(ordonnerPartenaires(groupe, adj, byBirth))
    }
    // Ordonner les unités sous leurs parents quand c'est possible.
    const key = (unit) => {
      const anchors = unit.flatMap(id => parentsOf(id)).map(p => pos[p]).filter(Boolean)
      if (anchors.length) return anchors.reduce((s, p) => s + p.x, 0) / anchors.length
      const b = byId[unit[0]].birth
      return b ? 100000 + +b.slice(0, 4) : 200000
    }
    units.sort((a, b) => key(a) - key(b))

    let x = 60
    for (const unit of units) {
      for (let i = 0; i < unit.length; i++) {
        pos[unit[i]] = { x, y: g * ROW_H }
        x += NODE_W + (i < unit.length - 1 ? GAP_COUPLE : 0)
      }
      x += GAP_UNIT
    }
  }

  const width = Math.max(1050, ...Object.values(pos).map(p => p.x + NODE_W + 60))
  const height = Math.max(560, ...Object.values(pos).map(p => p.y + NODE_H + 60))
  return { pos, gen, generations: genLevels.length, width, height }
}

// Tracés SVG : trait horizontal entre partenaires, descente vers chaque enfant.
// Les deux sont déduits indépendamment l'un de l'autre : une naissance relie
// l'enfant à ses parents même si aucun mariage n'a été saisi entre eux.
export function treePaths(pos, events, { curved, isLit, hover }) {
  const out = []

  // Partenaires : les époux d'un mariage, et les parents d'un même enfant.
  const couples = new Map()
  const addCouple = (a, b) => {
    if (!a || !b || a === b || !pos[a] || !pos[b]) return
    const key = [a, b].slice().sort().join('|')
    if (!couples.has(key)) couples.set(key, [a, b])
  }
  for (const e of events) {
    if (e.type === 'mariage') {
      const ids = e.parts.filter(x => x[1] === 'époux' || x[1] === 'épouse').map(x => x[0])
      if (ids.length >= 2) addCouple(ids[0], ids[1])
    } else if (e.type === 'naissance') {
      const ps = e.parts.filter(x => x[1] === 'père' || x[1] === 'mère').map(x => x[0])
      if (ps.length >= 2) addCouple(ps[0], ps[1])
    }
  }
  for (const [a, b] of couples.values()) {
    const pa = pos[a], pb = pos[b]
    const l = pa.x < pb.x ? pa : pb, r = pa.x < pb.x ? pb : pa
    const y = l.y + NODE_H / 2
    out.push({ d: 'M' + (l.x + NODE_W) + ',' + y + ' H' + r.x, dim: hover && !(isLit(a) && isLit(b)) ? '1' : null })
  }

  for (const e of events.filter(e => e.type === 'naissance')) {
    const child = (e.parts.find(x => x[1] === 'enfant') || [])[0]
    if (!child || !pos[child]) continue
    const ps = e.parts.filter(x => x[1] === 'père' || x[1] === 'mère').map(x => x[0]).filter(id => pos[id])
    if (!ps.length) continue
    // Deux parents : on part du milieu de leur trait de couple. Un seul : du
    // bas de sa carte, faute de trait horizontal où s'accrocher.
    const xs = ps.map(id => pos[id].x + NODE_W / 2)
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length
    const rowY = Math.max(...ps.map(id => pos[id].y))
    const startY = rowY + (ps.length >= 2 ? NODE_H / 2 : NODE_H)
    const busY = rowY + NODE_H + 43
    const kcx = pos[child].x + NODE_W / 2, kt = pos[child].y
    const dim = hover && !(isLit(child) || ps.some(isLit)) ? '1' : null
    if (curved) out.push({ d: 'M' + mx + ',' + startY + ' C' + mx + ',' + busY + ' ' + kcx + ',' + (busY - 20) + ' ' + kcx + ',' + kt, dim })
    else out.push({ d: 'M' + mx + ',' + startY + ' V' + busY + ' H' + kcx + ' V' + kt, dim })
  }
  return out
}
