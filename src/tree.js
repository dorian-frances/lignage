// Calcul de l'arbre : générations et positions dérivées des événements
// de type naissance (liens parents/enfant) et mariage (couples).

export const NODE_W = 180
export const NODE_H = 64
const GAP_COUPLE = 30
const GAP_UNIT = 90
const ROW_H = 150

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

  for (const g of genLevels) {
    const placed = new Set()
    const units = []
    const sorted = rows[g].slice().sort((a, b) => (byId[a].birth || '9999') < (byId[b].birth || '9999') ? -1 : 1)
    for (const id of sorted) {
      if (placed.has(id)) continue
      placed.add(id)
      const partner = spousesOf(id).find(s => gen[s] === g && !placed.has(s))
      if (partner) { placed.add(partner); units.push([id, partner]) } else units.push([id])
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

// Tracés SVG : trait horizontal entre époux, descente vers chaque enfant commun.
export function treePaths(pos, people, events, { parentsOf, childrenOf, curved, isLit, hover }) {
  const out = []
  const byId = Object.fromEntries(people.map(p => [p.id, p]))
  for (const e of events.filter(e => e.type === 'mariage')) {
    const ids = e.parts.filter(x => x[1] === 'époux' || x[1] === 'épouse').map(x => x[0])
    if (ids.length < 2) continue
    const a = byId[ids[0]], b = byId[ids[1]]
    if (!a || !b || !pos[a.id] || !pos[b.id]) continue
    const pa = pos[a.id], pb = pos[b.id]
    const l = pa.x < pb.x ? pa : pb, r = pa.x < pb.x ? pb : pa
    const y = l.y + NODE_H / 2
    out.push({ d: 'M' + (l.x + NODE_W) + ',' + y + ' H' + r.x, dim: hover && !(isLit(a.id) && isLit(b.id)) ? '1' : null })
    const mx = (l.x + NODE_W / 2 + r.x + NODE_W / 2) / 2
    const kids = childrenOf(a.id).filter(k => parentsOf(k).includes(b.id)).map(k => pos[k] && k).filter(Boolean)
    if (!kids.length) continue
    const busY = l.y + NODE_H + 43
    for (const k of kids) {
      const kcx = pos[k].x + NODE_W / 2, kt = pos[k].y
      const dim = hover && !(isLit(k) || isLit(a.id)) ? '1' : null
      if (curved) out.push({ d: 'M' + mx + ',' + y + ' C' + mx + ',' + busY + ' ' + kcx + ',' + (busY - 20) + ' ' + kcx + ',' + kt, dim })
      else out.push({ d: 'M' + mx + ',' + y + ' V' + busY + ' H' + kcx + ' V' + kt, dim })
    }
  }
  return out
}
