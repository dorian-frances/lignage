// Calcul de l'arbre : générations et positions dérivées des événements
// de type naissance (liens parents/enfant) et mariage (couples).
//
// L'ordre des personnes sur une rangée n'est pas arbitraire : il est choisi
// pour éviter que les traits se croisent, par l'heuristique du barycentre
// (cadre de Sugiyama). Chaque personne « veut » se placer sous ses parents ;
// on trie chaque rangée selon cette envie, en alternant passes descendantes et
// montantes, et on garde l'ordre qui produit le moins de croisements. `ordre.js`
// l'améliore ensuite en pesant aussi la longueur des traits : quelques croisements
// valent mieux qu'un trait qui longe tout l'arbre. Les positions en pixels viennent
// en dernier, à ordre constant.

import { ameliorerOrdre } from './ordre.js'

export const NODE_W = 172
export const NODE_H = 78
const GAP_COUPLE = 58   // laisse la place du signe d'union et de son année
const GAP_FRATRIE = 26
const GAP_FAMILLE = 60
export const ROW_H = 208
const PASSES = 24
const PROFONDEUR = 80
const ALIGNEMENTS = 40

const moyenne = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null

// Position de chaque personne dans sa rangée, groupes aplatis.
const positions = (groupes) => {
  const m = new Map()
  let i = 0
  for (const gr of groupes) for (const id of gr) m.set(id, i++)
  return m
}

// Barycentre : position moyenne des voisins d'une personne dans la rangée
// adjacente. `null` quand elle n'y a aucun voisin — on ne saura pas où la
// mettre, et elle ne doit alors pas bouger.
const barycentre = (id, voisinsDe, idx) =>
  moyenne(voisinsDe(id).map(x => idx.get(x)).filter(x => x !== undefined))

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
  // Un réseau en chaîne (A–B–C–D) ne tient pas autour d'un seul pivot : on le
  // déroule de proche en proche plutôt que d'éloigner deux partenaires.
  if (adj[pivot].size < groupe.length - 1) return derouler(groupe, adj, parScore)
  const autres = groupe.filter(n => n !== pivot).sort(parScore)
  const moitie = Math.ceil(autres.length / 2)
  return [...autres.slice(0, moitie), pivot, ...autres.slice(moitie)]
}

function derouler(groupe, adj, parScore) {
  const bouts = groupe.filter(n => adj[n].size === 1).sort(parScore)
  const vus = new Set(), out = []
  const suivre = (n) => {
    if (vus.has(n)) return
    vus.add(n)
    out.push(n)
    ;[...adj[n]].sort((a, b) => adj[a].size - adj[b].size).forEach(suivre)
  }
  ;[...bouts, ...groupe].forEach(suivre)
  return out
}

// D'où descendent les enfants d'une union : du milieu des parents s'ils sont
// voisins ; sinon de sous le partenaire excentré, seul endroit qui désigne cette
// union et pas une autre. `rang` donne une position, `nbUnions` départage.
const ancreUnion = (parents, rang, nbUnions) => {
  if (parents.length < 2 || Math.abs(rang(parents[0]) - rang(parents[1])) === 1) return parents
  return [parents.slice().sort((a, b) => nbUnions(a) - nbUnions(b))[0]]
}

// Nombre de paires dont l'ordre s'inverse entre le haut et le bas. Trié par le
// haut, il reste à compter, pour chaque arête, celles déjà vues qui arrivent plus
// à droite (arbre de Fenwick) : n log n au lieu de n². À départ égal, le tri range
// les arrivées dans l'ordre : elles ne comptent pas.
function inversions(aretes) {
  aretes.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let max = 0
  for (const a of aretes) if (a[1] > max) max = a[1]
  const arbre = new Int32Array(max + 2)
  let total = 0
  for (let i = 0; i < aretes.length; i++) {
    let avant = 0
    for (let k = aretes[i][1] + 1; k > 0; k -= k & -k) avant += arbre[k]
    total += i - avant
    for (let k = aretes[i][1] + 1; k <= max + 1; k += k & -k) arbre[k]++
  }
  return total
}

// Compte les croisements réellement dessinés. Le trait qui descend vers un
// enfant part du milieu de ses parents : c'est donc ce point qu'on compare, et
// non chaque parent séparément. Deux traits se croisent quand leurs extrémités
// sont dans l'ordre inverse en haut et en bas.
export function compterCroisements(ordre, genLevels, parentsOf, nbUnions = () => 1) {
  let total = 0
  for (let k = 1; k < genLevels.length; k++) {
    const idxHaut = positions(ordre[genLevels[k - 1]])
    const idxBas = positions(ordre[genLevels[k]])
    const aretes = []
    for (const gr of ordre[genLevels[k]]) {
      for (const enfant of gr) {
        const ps = parentsOf(enfant).filter(p => idxHaut.has(p))
        if (ps.length) aretes.push([moyenne(ancreUnion(ps, p => idxHaut.get(p), nbUnions).map(p => idxHaut.get(p))), idxBas.get(enfant)])
      }
    }
    total += inversions(aretes)
  }
  return total
}

// Chaque relation se relit des milliers de fois pendant un calcul.
const retenir = (f) => {
  const m = new Map()
  return (id) => { let v = m.get(id); if (v === undefined) m.set(id, v = f(id)); return v }
}

export function layoutTree(people, relations) {
  const parentsOf = retenir(relations.parentsOf), childrenOf = retenir(relations.childrenOf), spousesOf = retenir(relations.spousesOf)
  const ids = people.map(p => p.id)
  const byId = Object.fromEntries(people.map(p => [p.id, p]))

  // Génération : enfant ≥ parent + 1, conjoints alignés. Relaxation bornée : une
  // filiation circulaire ne se stabiliserait jamais. La borne suit la profondeur
  // possible de l'arbre, pas un nombre fixe qui couperait une longue lignée.
  const gen = Object.fromEntries(ids.map(id => [id, 0]))
  for (let pass = 0; pass < Math.min(ids.length, PROFONDEUR); pass++) {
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

  // Une souche se place juste au-dessus de ses enfants, pas tout en haut : une
  // branche remontée plus loin qu'une autre laisserait sinon un trait traverser
  // plusieurs rangées. On ne descend un réseau de partenaires que d'un bloc.
  for (const id of ids.slice().sort((a, b) => gen[b] - gen[a])) {
    const reseau = [id]
    for (const n of reseau) for (const s of spousesOf(n)) if (gen[s] !== undefined && !reseau.includes(s)) reseau.push(s)
    if (reseau.some(n => parentsOf(n).some(p => gen[p] !== undefined))) continue
    const enfants = reseau.flatMap(n => childrenOf(n)).map(c => gen[c]).filter(g => g !== undefined)
    if (!enfants.length) continue
    const cible = Math.min(...enfants) - 1
    if (cible > gen[id]) reseau.forEach(n => { gen[n] = cible })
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

  const nbUnions = (id) => spousesOf(id).length

  // On alterne les passes et on retient le meilleur résultat mesuré : le
  // barycentre est une heuristique, rien ne garantit qu'une passe améliore.
  let meilleur = ordre
  let min = compterCroisements(ordre, genLevels, parentsOf, nbUnions)
  for (let i = 0; i < PASSES && min > 0; i++) {
    ordre = passe(ordre, i % 2 === 0)
    const c = compterCroisements(ordre, genLevels, parentsOf, nbUnions)
    if (c < min) { min = c; meilleur = ordre }
  }

  meilleur = ameliorerOrdre(meilleur, genLevels, {
    parentsOf, nbUnions, ancreUnion, inversions, naissance: (id) => byId[id].birth, mesures: { NODE_W, GAP_COUPLE, GAP_FRATRIE, GAP_FAMILLE }
  })
  min = compterCroisements(meilleur, genLevels, parentsOf, nbUnions)
  const pos = aligner(meilleur, genLevels, { parentsOf, childrenOf, nbUnions })
  const xs = Object.values(pos).map(p => p.x), ys = Object.values(pos).map(p => p.y)
  const width = xs.length ? Math.max(...xs) + NODE_W : 0
  const height = ys.length ? Math.max(...ys) + NODE_H : 0
  return { pos, gen, generations: genLevels.length, width, height, croisements: min }
}

// ---- positions ----
//
// L'ordre étant fixé, chaque groupe « veut » se trouver sous ses parents et
// au-dessus de ses enfants. On satisfait ces envies au mieux, rangée après
// rangée, sans jamais rapprocher deux groupes sous leur écart minimal.

// Moindres carrés sous contrainte d'écart (régression isotone) : la solution
// exacte, là où pousser les cartes de gauche à droite dériverait.
export function repartir(souhaits, ecarts, poids) {
  const decalage = [0]
  for (let i = 0; i < ecarts.length; i++) decalage.push(decalage[i] + ecarts[i])
  const blocs = []
  souhaits.forEach((s, i) => {
    let b = { v: s - decalage[i], p: poids[i], n: 1 }
    while (blocs.length && blocs[blocs.length - 1].v > b.v) {
      const a = blocs.pop()
      b = { v: (a.v * a.p + b.v * b.p) / (a.p + b.p), p: a.p + b.p, n: a.n + b.n }
    }
    blocs.push(b)
  })
  return blocs.flatMap(b => Array(b.n).fill(b.v)).map((v, i) => v + decalage[i])
}

function aligner(ordre, genLevels, { parentsOf, childrenOf, nbUnions }) {
  const largeur = (gr) => gr.length * NODE_W + (gr.length - 1) * GAP_COUPLE
  // Personnes et groupes deviennent des numéros : la boucle ne manipule plus que
  // des nombres.
  const numero = new Map(), groupeDe = [], dansGroupe = [], rangDans = [], groupes = [], rangees = []
  for (const g of genLevels) {
    rangees.push(ordre[g].map(gr => {
      const k = groupes.push(gr) - 1
      gr.forEach((id, i) => {
        numero.set(id, groupeDe.length)
        groupeDe.push(k)
        dansGroupe.push(i * (NODE_W + GAP_COUPLE) + NODE_W / 2) // centre, relatif au bord gauche du groupe
        rangDans.push(i)
      })
      return k
    }))
  }
  const connus = (ids) => ids.filter(id => numero.has(id))
  const ancre = (parents) => ancreUnion(parents, id => rangDans[numero.get(id)], nbUnions)
  const cleParents = groupes.map(gr => new Set(gr.flatMap(id => connus(parentsOf(id)).length ? [connus(parentsOf(id)).slice().sort().join()] : [])))
  const memesParents = (a, b) => { for (const k of cleParents[a]) if (cleParents[b].has(k)) return true; return false }

  const x = new Float64Array(groupes.length)
  const centre = (n) => x[groupeDe[n]] + dansGroupe[n]
  const ecarts = rangees.map(r => {
    const e = r.slice(1).map((k, i) => largeur(groupes[r[i]]) + (memesParents(r[i], k) ? GAP_FRATRIE : GAP_FAMILLE))
    let courant = 0
    r.forEach((k, i) => { x[k] = courant; courant += e[i] || 0 })
    return e
  })

  // Ce que chaque groupe demande. Qui dépend de qui ne change plus : seules les
  // positions bougent d'une passe à l'autre.
  const versParents = groupes.map(gr => gr.flatMap(id => {
    const ps = connus(parentsOf(id))
    return ps.length ? [{ ancres: ancre(ps).map(p => numero.get(p)), decalage: dansGroupe[numero.get(id)] }] : []
  }))
  const versEnfants = groupes.map(gr => {
    const parUnion = new Map()
    for (const id of gr) for (const c of connus(childrenOf(id))) {
      const ps = connus(parentsOf(c)).filter(p => gr.includes(p))
      const cle = ps.slice().sort().join()
      if (!parUnion.has(cle)) parUnion.set(cle, { ps, enfants: new Set() })
      parUnion.get(cle).enfants.add(numero.get(c))
    }
    return [...parUnion.values()].map(({ ps, enfants }) => ({ enfants: [...enfants], decalage: moyenne(ancre(ps).map(id => dansGroupe[numero.get(id)])) }))
  })
  const souhait = (k, bas, haut) => {
    let somme = 0, n = 0
    if (bas) for (const { ancres, decalage } of versParents[k]) {
      let s = 0
      for (const a of ancres) s += centre(a)
      somme += s / ancres.length - decalage
      n++
    }
    if (haut) for (const { enfants, decalage } of versEnfants[k]) {
      let min = Infinity, max = -Infinity
      for (const e of enfants) { const c = centre(e); if (c < min) min = c; if (c > max) max = c }
      somme += (min + max) / 2 - decalage
      n++
    }
    return { v: n ? somme / n : x[k], p: n || 0.05 }
  }

  for (let i = 0; i < ALIGNEMENTS; i++) {
    const versLeBas = i % 2 === 0
    // Les dernières passes tiennent compte des deux côtés à la fois.
    const final = i >= ALIGNEMENTS - 8
    for (let j = 0; j < rangees.length; j++) {
      const r = versLeBas ? j : rangees.length - 1 - j
      const s = rangees[r].map(k => souhait(k, final || versLeBas, final || !versLeBas))
      repartir(s.map(a => a.v), ecarts[r], s.map(a => a.p)).forEach((v, k) => { x[rangees[r][k]] = v })
    }
  }

  let gauche = Infinity
  for (const v of x) if (v < gauche) gauche = v
  const haut = genLevels[0] || 0
  const pos = {}
  genLevels.forEach((g) => {
    for (const gr of ordre[g]) for (const id of gr) {
      pos[id] = { x: Math.round(centre(numero.get(id)) - NODE_W / 2 - gauche), y: (g - haut) * ROW_H }
    }
  })
  return pos
}

// ---- liens ----
//
// Chaque trait du tableau est un événement, ou se déduit d'un événement : une
// union vient d'un mariage *ou* d'un enfant commun, une descente d'une naissance.
// Géométrie seule — le tracé à main levée est l'affaire de `trait.js`.
export function liensArbre(pos, events) {
  const milieu = (id) => pos[id].x + NODE_W / 2
  const unions = new Map()
  const ajouter = (a, b, e) => {
    if (!a || !b || a === b || !pos[a] || !pos[b]) return
    const cle = [a, b].slice().sort().join('|')
    const u = unions.get(cle) || { cle, a, b, eventId: null, date: null }
    // Le mariage l'emporte : c'est lui qu'on ouvre en cliquant sur l'union.
    if (e && !u.eventId) { u.eventId = e.id; u.date = e.date || null }
    unions.set(cle, u)
  }
  const parents = (e) => e.parts.filter(x => (x[1] === 'père' || x[1] === 'mère') && pos[x[0]]).map(x => x[0])
  for (const e of events) {
    if (e.type === 'mariage') {
      const ids = e.parts.filter(x => x[1] === 'époux' || x[1] === 'épouse').map(x => x[0])
      if (ids.length >= 2) ajouter(ids[0], ids[1], e)
    } else if (e.type === 'naissance') {
      const ps = parents(e)
      if (ps.length >= 2) ajouter(ps[0], ps[1], null)
    }
  }

  const nb = {}
  for (const u of unions.values()) { nb[u.a] = (nb[u.a] || 0) + 1; nb[u.b] = (nb[u.b] || 0) + 1 }

  for (const u of unions.values()) {
    const [g, d] = pos[u.a].x < pos[u.b].x ? [u.a, u.b] : [u.b, u.a]
    const ecart = pos[d].x - pos[g].x - NODE_W
    if (ecart <= GAP_COUPLE + 1 && pos[g].y === pos[d].y) {
      const y = pos[g].y + NODE_H / 2
      Object.assign(u, {
        arc: false, de: { x: pos[g].x + NODE_W, y }, vers: { x: pos[d].x, y },
        signe: { x: (pos[g].x + NODE_W + pos[d].x) / 2, y },
        depart: { x: (pos[g].x + NODE_W + pos[d].x) / 2, y: y + 13 }
      })
    } else {
      // Une carte tierce les sépare : l'union passe au-dessus d'elle, et les
      // enfants descendent de sous le partenaire excentré.
      const [pivot, autre] = (nb[u.a] >= nb[u.b]) ? [u.a, u.b] : [u.b, u.a]
      const sens = Math.sign(pos[autre].x - pos[pivot].x) || 1
      const de = { x: milieu(pivot) + sens * NODE_W * 0.3, y: pos[pivot].y }
      const vers = { x: milieu(autre) - sens * NODE_W * 0.2, y: pos[autre].y }
      const haut = Math.min(de.y, vers.y) - 44
      Object.assign(u, {
        arc: true, de, vers, haut,
        signe: { x: (de.x + vers.x) / 2, y: Math.min(de.y, vers.y) - 33 },
        depart: { x: milieu(autre), y: pos[autre].y + NODE_H }
      })
    }
  }

  const descentes = []
  for (const e of events) {
    if (e.type !== 'naissance') continue
    const enfant = (e.parts.find(x => x[1] === 'enfant') || [])[0]
    const ps = parents(e).filter(p => p !== enfant)
    if (!enfant || !pos[enfant] || !ps.length) continue
    const union = ps.length >= 2 ? unions.get([ps[0], ps[1]].sort().join('|')) : null
    const bas = Math.max(...ps.map(p => pos[p].y)) + NODE_H
    descentes.push({
      eventId: e.id, enfant, parents: ps, bas,
      de: union ? union.depart : { x: milieu(ps[0]), y: pos[ps[0]].y + NODE_H },
      vers: { x: milieu(enfant), y: pos[enfant].y }
    })
  }
  return { unions: [...unions.values()], descentes }
}

// Ce dont dépend le placement, et rien d'autre : qui est là, qui descend de qui,
// qui est uni à qui, et l'ordre des naissances. Corriger une note, un lieu ou un
// métier ne change pas cette empreinte, donc ne recalcule pas l'arbre.
export function empreinte(people, events, vitals) {
  let t = ''
  for (const p of people) t += p.id + ':' + ((vitals[p.id] || {}).birth || p.birth || '') + ';'
  for (const e of events) {
    if (e.type !== 'naissance' && e.type !== 'mariage') continue
    t += '|' + e.type[0]
    for (const [id, role] of e.parts) t += id + '=' + role + ','
  }
  return t
}

// Un rectangle { x, y, w, h } en touche-t-il un autre ?
export const touche = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

// Le même trait, dessiné depuis son point de départ : quand tout l'arbre se décale,
// le tracé reste le même et n'a pas à être refait.
export const relatif = (l) => {
  const { x, y } = l.de
  return { ...l, de: { x: 0, y: 0 }, vers: { x: l.vers.x - x, y: l.vers.y - y }, bas: l.bas - y, haut: l.haut - y }
}

// L'emprise d'un trait, pour savoir s'il faut le dessiner.
export const emprise = (l) => {
  const xs = [l.de.x, l.vers.x], ys = [l.de.y, l.vers.y, l.haut ?? l.de.y]
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x: x - 30, y: y - 30, w: Math.max(...xs) - x + 60, h: Math.max(...ys) - y + 60 }
}
