// Calcul de l'arbre : générations et positions dérivées des événements
// de type naissance (liens parents/enfant) et mariage (couples).
//
// L'ordre des personnes sur une rangée n'est pas arbitraire : il est choisi
// pour éviter que les traits se croisent, par l'heuristique du barycentre
// (cadre de Sugiyama). Chaque personne « veut » se placer sous ses parents ;
// on trie chaque rangée selon cette envie, en alternant passes descendantes et
// montantes, et on garde l'ordre qui produit le moins de croisements.

export const NODE_W = 180
export const NODE_H = 64
const GAP_COUPLE = 30
const GAP_UNIT = 90
const ROW_H = 150
const PASSES = 8

const moyenne = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null

// Position de chaque personne dans sa rangée, groupes aplatis.
const positions = (groupes) => {
  const m = {}
  let i = 0
  for (const gr of groupes) for (const id of gr) m[id] = i++
  return m
}

// Barycentre : position moyenne des voisins d'une personne dans la rangée
// adjacente. `null` quand elle n'y a aucun voisin — on ne saura pas où la
// mettre, et elle ne doit alors pas bouger.
const barycentre = (id, voisinsDe, idx) =>
  moyenne(voisinsDe(id).map(x => idx[x]).filter(x => x !== undefined))

// Tri partiel : seuls les éléments porteurs d'un score sont réordonnés entre
// eux ; ceux qui n'en ont pas conservent leur emplacement. C'est la variante
// habituelle du barycentre — sans quoi une personne sans parents connus se
// retrouverait arbitrairement rejetée à une extrémité.
function trierEnPlace(elems, score) {
  const fixes = new Map()
  const mobiles = []
  elems.forEach((e, i) => {
    const s = score(e)
    if (s == null) fixes.set(i, e)
    else mobiles.push({ e, s })
  })
  mobiles.sort((a, b) => a.s - b.s)
  const out = []
  let k = 0
  for (let i = 0; i < elems.length; i++) out.push(fixes.has(i) ? fixes.get(i) : mobiles[k++].e)
  return out
}

// Ordonne un réseau de partenaires sur une ligne. Deux contraintes s'y
// rencontrent : chaque couple doit rester adjacent (une personne à unions
// multiples est donc placée entre ses partenaires), et chacun doit tendre vers
// ses propres parents.
function ordonnerPartenaires(groupe, adj, score, byBirth) {
  if (groupe.length === 1) return groupe
  const cle = (id) => { const s = score(id); return s == null ? Infinity : s }
  const parScore = (a, b) => (cle(a) - cle(b)) || byBirth(a, b)
  if (groupe.length === 2) return groupe.slice().sort(parScore)
  const pivot = groupe.slice().sort((a, b) => adj[b].size - adj[a].size)[0]
  const autres = groupe.filter(n => n !== pivot).sort(parScore)
  const moitie = Math.ceil(autres.length / 2)
  return [...autres.slice(0, moitie), pivot, ...autres.slice(moitie)]
}

// Compte les croisements réellement dessinés. Le trait qui descend vers un
// enfant part du milieu de ses parents : c'est donc ce point qu'on compare, et
// non chaque parent séparément. Deux traits se croisent quand leurs extrémités
// sont dans l'ordre inverse en haut et en bas.
export function compterCroisements(ordre, genLevels, parentsOf) {
  let total = 0
  for (let k = 1; k < genLevels.length; k++) {
    const idxHaut = positions(ordre[genLevels[k - 1]])
    const idxBas = positions(ordre[genLevels[k]])
    const aretes = []
    for (const gr of ordre[genLevels[k]]) {
      for (const enfant of gr) {
        const ps = parentsOf(enfant).map(p => idxHaut[p]).filter(x => x !== undefined)
        if (ps.length) aretes.push([moyenne(ps), idxBas[enfant]])
      }
    }
    for (let i = 0; i < aretes.length; i++) {
      for (let j = i + 1; j < aretes.length; j++) {
        if ((aretes[i][0] - aretes[j][0]) * (aretes[i][1] - aretes[j][1]) < 0) total++
      }
    }
  }
  return total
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

  const rows = {}
  for (const id of ids) (rows[gen[id]] = rows[gen[id]] || []).push(id)
  const genLevels = Object.keys(rows).map(Number).sort((a, b) => a - b)

  const byBirth = (a, b) => ((byId[a] || {}).birth || '9999') < ((byId[b] || {}).birth || '9999') ? -1 : 1

  // Groupes de partenaires : un réseau entier, pas seulement un couple — une
  // personne peut avoir eu des enfants avec plusieurs autres, toutes doivent
  // rester voisines. Ces groupes sont les blocs que l'on réordonne ensuite.
  const adjParGen = {}
  let ordre = {}
  for (const g of genLevels) {
    const inRow = new Set(rows[g])
    const adj = {}
    for (const id of rows[g]) adj[id] = new Set(spousesOf(id).filter(s => inRow.has(s)))
    adjParGen[g] = adj

    const placed = new Set()
    const groupes = []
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
      // Dès la construction, la contrainte d'adjacence des couples s'applique :
      // les passes suivantes peuvent ne jamais s'exécuter s'il n'y a aucun
      // croisement à corriger, mais un pivot doit rester au centre.
      groupes.push(ordonnerPartenaires(groupe, adj, () => null, byBirth))
    }
    ordre[g] = groupes
  }

  // Une passe réordonne chaque rangée d'après la rangée voisine, du haut vers
  // le bas (on suit les parents) ou du bas vers le haut (on suit les enfants).
  const passe = (depart, versLeBas) => {
    const suivant = { ...depart }
    const niveaux = versLeBas ? genLevels.slice(1) : genLevels.slice(0, -1).reverse()
    for (const g of niveaux) {
      const voisine = versLeBas ? g - 1 : g + 1
      if (!suivant[voisine]) continue
      const idx = positions(suivant[voisine])
      const voisinsDe = versLeBas ? parentsOf : childrenOf
      const score = (id) => barycentre(id, voisinsDe, idx)
      const groupes = suivant[g].map(gr => ordonnerPartenaires(gr, adjParGen[g], score, byBirth))
      suivant[g] = trierEnPlace(groupes, gr => moyenne(gr.map(score).filter(s => s != null)))
    }
    return suivant
  }

  // On alterne les passes et on retient le meilleur résultat mesuré : le
  // barycentre est une heuristique, rien ne garantit qu'une passe améliore.
  let meilleur = ordre
  let min = compterCroisements(ordre, genLevels, parentsOf)
  for (let i = 0; i < PASSES && min > 0; i++) {
    ordre = passe(ordre, i % 2 === 0)
    const c = compterCroisements(ordre, genLevels, parentsOf)
    if (c < min) { min = c; meilleur = ordre }
  }

  const pos = {}
  for (const g of genLevels) {
    let x = 60
    for (const groupe of meilleur[g]) {
      for (let i = 0; i < groupe.length; i++) {
        pos[groupe[i]] = { x, y: g * ROW_H }
        x += NODE_W + (i < groupe.length - 1 ? GAP_COUPLE : 0)
      }
      x += GAP_UNIT
    }
  }

  const width = Math.max(1050, ...Object.values(pos).map(p => p.x + NODE_W + 60))
  const height = Math.max(560, ...Object.values(pos).map(p => p.y + NODE_H + 60))
  return { pos, gen, generations: genLevels.length, width, height, croisements: min }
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
