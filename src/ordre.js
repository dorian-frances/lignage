// Améliore l'ordre des rangées de l'arbre. Module pur.
//
// L'heuristique du barycentre (`tree.js`) ne compte que les croisements : elle
// préfère un trait qui longe tout l'arbre à deux traits courts qui se croisent, et
// n'essaie jamais de déplacer une branche entière. On part de son résultat, on
// repère les traits les plus longs, et l'on tente de rapprocher leurs deux bouts en
// emmenant toute la branche. N'est gardé que ce qui abaisse le coût total.

// Ce que coûte un croisement, en pixels de trait : au-delà, mieux vaut croiser.
export const COUT_CROISEMENT = 260
// Un trait deux fois plus long gêne plus que deux fois plus.
const LONG = 700
const coutTrait = (d) => d + d * d / LONG

// Un cadet placé avant son aîné. Assez pour trancher entre deux placements voisins,
// et que l'arbre ne se retourne pas d'un ajout à l'autre ; trop peu pour tirer un trait.
const COUT_FRATRIE = 90

const TOURS = 12          // alternances d'alignement par essai : assez pour comparer
const TRAITS_VISES = 5    // traits les plus longs que l'on cherche à raccourcir
const EFFORT = 100000     // essais par départ, multipliés par le nombre de personnes

export function ameliorerOrdre(ordre, genLevels, { parentsOf, nbUnions, naissance, ancreUnion, inversions, mesures }) {
  const { NODE_W, GAP_COUPLE, GAP_FRATRIE, GAP_FAMILLE } = mesures
  const PAS = NODE_W + GAP_COUPLE
  const ids = [], numero = new Map(), groupeDe = [], rangeeDe = []
  let membres = [], rangees = []
  genLevels.forEach((g, r) => {
    rangees.push(ordre[g].map(gr => {
      const k = membres.length
      membres.push(gr.map(id => { numero.set(id, ids.length); ids.push(id); groupeDe.push(k); return ids.length - 1 }))
      rangeeDe.push(r)
      return k
    }))
  })
  const G = membres.length
  if (G < 3) return ordre

  // Une union et ses enfants : le trait part d'un seul point, à calculer une fois.
  const unions = [], unionDe = new Array(ids.length).fill(-1), parCle = new Map(), sortantes = membres.map(() => [])
  ids.forEach((id, e) => {
    const ps = parentsOf(id).map(p => numero.get(p)).filter(p => p !== undefined && p !== e)
    if (!ps.length) return
    const cle = ps.slice().sort((a, b) => a - b).join()
    if (!parCle.has(cle)) {
      parCle.set(cle, unions.length)
      sortantes[groupeDe[ps[0]]].push(unions.length)
      unions.push({ g: groupeDe[ps[0]], ps, enfants: [] })
    }
    const u = parCle.get(cle)
    unions[u].enfants.push(e)
    unionDe[e] = u
  })
  if (!unions.length) return ordre
  // Les enfants de l'aîné au cadet ; sans date, on ne sait pas les ranger.
  // L'ordre compte d'autant plus que les branches sont fournies : ce sont elles qui
  // donnent son sens à l'arbre, pas les derniers-nés sans enfants.
  const descendance = new Array(ids.length).fill(1)
  for (let r = rangees.length - 1; r >= 0; r--) for (const k of rangees[r]) for (const u of sortantes[k]) {
    const n = unions[u].enfants.reduce((t, e) => t + descendance[e], 0)
    for (const p of unions[u].ps) descendance[p] += n
  }
  for (const o of unions) o.aines = o.enfants.filter(e => naissance(ids[e])).sort((a, b) => naissance(ids[a]) < naissance(ids[b]) ? -1 : 1)

  const freres = new Map()
  const memesParents = (a, b) => {
    const cle = a < b ? a * G + b : b * G + a
    if (!freres.has(cle)) freres.set(cle, membres[a].some(i => unionDe[i] >= 0 && membres[b].some(j => unionDe[j] === unionDe[i])))
    return freres.get(cle)
  }

  // ---- évaluer un ordre ----
  //
  // Le cœur de la recherche, appelé des centaines de fois : pas d'allocation
  // superflue, et l'on garde ce qui ne dépend que d'une rangée ou des couples.

  const largeur = membres.map(m => m.length * PAS - GAP_COUPLE)

  // Où se trouve chacun dans son groupe, et d'où descend chaque union.
  const parCouples = new WeakMap()
  const geometrie = (qui) => {
    let g = parCouples.get(qui)
    if (g) return g
    g = { dans: new Float64Array(ids.length), depart: new Float64Array(unions.length) }
    const rang = new Int32Array(ids.length)
    for (const m of qui) m.forEach((n, i) => { rang[n] = i; g.dans[n] = i * PAS + NODE_W / 2 })
    unions.forEach((o, u) => {
      const as = ancreUnion(o.ps, n => rang[n], n => nbUnions(ids[n]))
      g.depart[u] = as.reduce((t, a) => t + g.dans[a], 0) / as.length
    })
    parCouples.set(qui, g)
    return g
  }
  // Décalage minimal de chaque groupe d'une rangée depuis le premier.
  const parRangee = new WeakMap()
  const decalages = (l) => {
    let d = parRangee.get(l)
    if (d) return d
    d = new Float64Array(l.length)
    for (let i = 1; i < l.length; i++) d[i] = d[i - 1] + largeur[l[i - 1]] + (memesParents(l[i - 1], l[i]) ? GAP_FRATRIE : GAP_FAMILLE)
    parRangee.set(l, d)
    return d
  }
  // Comme `repartir` (tree.js), mais sur place et sans rien allouer.
  const voeu = new Float64Array(G), poids = new Float64Array(G), bv = new Float64Array(G), bp = new Float64Array(G), bn = new Int32Array(G)
  const etaler = (l, x) => {
    const d = decalages(l)
    let nb = 0
    for (let i = 0; i < l.length; i++) {
      let v = voeu[i] - d[i], p = poids[i], n = 1
      while (nb && bv[nb - 1] > v) { nb--; v = (bv[nb] * bp[nb] + v * p) / (bp[nb] + p); p += bp[nb]; n += bn[nb] }
      bv[nb] = v; bp[nb] = p; bn[nb++] = n
    }
    for (let b = 0, i = 0; b < nb; b++) for (let k = 0; k < bn[b]; k++, i++) x[l[i]] = bv[b] + d[i]
  }

  const evaluer = (lignes, qui, x0) => {
    const { dans, depart } = geometrie(qui), x = Float64Array.from(x0)
    // Un groupe qui vient de bouger peut chevaucher ses voisins : on remet au large.
    for (const l of lignes) { for (let i = 0; i < l.length; i++) { voeu[i] = x[l[i]]; poids[i] = 1 } etaler(l, x) }
    for (let t = 0; t < TOURS; t++) {
      const bas = t % 2 === 0 || t >= TOURS - 4, haut = t % 2 === 1 || t >= TOURS - 4
      for (let j = 0; j < lignes.length; j++) {
        const l = lignes[t % 2 ? lignes.length - 1 - j : j]
        for (let i = 0; i < l.length; i++) {
          const k = l[i]
          let s = 0, nb = 0
          if (bas) for (const n of membres[k]) {
            const u = unionDe[n]
            if (u >= 0) { s += x[unions[u].g] + depart[u] - dans[n]; nb++ }
          }
          if (haut) for (const u of sortantes[k]) {
            let min = Infinity, max = -Infinity
            for (const e of unions[u].enfants) { const c = x[groupeDe[e]] + dans[e]; if (c < min) min = c; if (c > max) max = c }
            s += (min + max) / 2 - depart[u]
            nb++
          }
          voeu[i] = nb ? s / nb : x[k]
          poids[i] = nb || 0.05
        }
        etaler(l, x)
      }
    }
    let cout = 0
    const traits = lignes.map(() => [])
    unions.forEach((o, u) => {
      const a = x[o.g] + depart[u]
      for (const e of o.enfants) {
        const c = x[groupeDe[e]] + dans[e]
        cout += coutTrait(Math.abs(c - a))
        traits[rangeeDe[o.g]].push([a, c])
      }
      for (let i = 1; i < o.aines.length; i++) {
        const a1 = o.aines[i - 1], a2 = o.aines[i]
        if (x[groupeDe[a1]] + dans[a1] > x[groupeDe[a2]] + dans[a2]) cout += COUT_FRATRIE * Math.sqrt(Math.min(descendance[a1], descendance[a2]))
      }
    })
    let croisements = 0
    for (const t of traits) {
      // `inversions` compte sur des rangs, pas sur des pixels.
      t.sort((a, b) => a[1] - b[1]).forEach((a, i) => { a[1] = i })
      croisements += inversions(t)
    }
    return { cout: cout + croisements * COUT_CROISEMENT, x, lignes, qui, croisements }
  }

  // ---- déplacer une branche ----

  const parentsDuGroupe = membres.map(m => [...new Set(m.filter(n => unionDe[n] >= 0).map(n => unions[unionDe[n]].g))])
  const enfantsDuGroupe = membres.map((_, k) => [...new Set(sortantes[k].flatMap(u => unions[u].enfants.map(e => groupeDe[e])))])
  // Un groupe et tout ce qui ne tient à l'arbre que par lui, vers le haut ou le bas.
  const branche = (k, vers, retour) => {
    const pris = new Set([k])
    for (const g of pris) for (const v of vers[g]) if (retour[v].every(h => pris.has(h))) pris.add(v)
    return [...pris]
  }
  const deplacer = ({ lignes, qui, x }, bloc, delta, cran) => {
    const pris = new Set(bloc), neuf = lignes.slice(), x1 = Float64Array.from(x)
    for (const k of bloc) x1[k] += delta
    for (const r of new Set(bloc.map(k => rangeeDe[k]))) {
      const restent = lignes[r].filter(k => !pris.has(k)), partent = lignes[r].filter(k => pris.has(k))
      const vise = x1[partent[0]] + (x1[partent[partent.length - 1]] + largeur[partent[partent.length - 1]] - x1[partent[0]]) / 2
      let i = restent.findIndex(k => x[k] + largeur[k] / 2 > vise)
      if (i < 0) i = restent.length
      i = Math.min(restent.length, Math.max(0, i + (r === rangeeDe[bloc[0]] ? cran : 0)))
      neuf[r] = [...restent.slice(0, i), ...partent, ...restent.slice(i)]
    }
    return [neuf, qui, x1]
  }
  // Retourner un couple, ou échanger deux partenaires autour d'une même personne :
  // l'adjacence des couples est conservée.
  const retournements = (qui, k) => {
    const m = qui[k]
    if (m.length < 2) return []
    const poser = (n) => { const q = qui.slice(); q[k] = n; return q }
    const out = [poser(m.slice().reverse())]
    const degre = m.map(n => nbUnions(ids[n])), pivot = degre.indexOf(Math.max(...degre))
    if (m.length > 2 && degre[pivot] >= m.length - 1) {
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
        if (i === pivot || j === pivot) continue
        const n = m.slice(); [n[i], n[j]] = [n[j], n[i]]; out.push(poser(n))
      }
    }
    return out
  }

  // ---- chercher ----

  let essais = 0
  let ici = null
  const essayer = (args) => {
    if (essais <= 0) return false
    essais--
    const e = evaluer(...args)
    if (e.cout >= ici.cout - 1) return false
    ici = e
    return true
  }
  const versLeBas = membres.map((_, k) => branche(k, enfantsDuGroupe, parentsDuGroupe))
  const versLeHaut = membres.map((_, k) => branche(k, parentsDuGroupe, enfantsDuGroupe))
  const blocsDe = (k) => [versLeHaut[k], versLeBas[k], [k]].filter((b, i, bs) => i === 0 || bs.slice(0, i).every(c => c.length !== b.length))

  // D'abord les traits les plus longs : amener un bout près de l'autre.
  const raccourcir = () => {
    const traits = []
    const { dans, depart } = geometrie(ici.qui)
    unions.forEach((o, u) => {
      const a = ici.x[o.g] + depart[u]
      for (const e of o.enfants) traits.push({ haut: o.g, bas: groupeDe[e], d: ici.x[groupeDe[e]] + dans[e] - a })
    })
    traits.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    for (const { haut, bas, d } of traits.slice(0, TRAITS_VISES)) {
      for (const [k, delta] of [[haut, d], [bas, -d]]) {
        for (const bloc of blocsDe(k)) for (const cran of [0, -1, 1]) if (essayer(deplacer(ici, bloc, delta, cran))) return true
      }
    }
    return false
  }
  // Puis de proche en proche : passer devant sa voisine, retourner un couple.
  const polir = () => {
    let mieux = false
    for (let k = 0; k < G; k++) {
      for (const q of retournements(ici.qui, k)) mieux = essayer([ici.lignes, q, ici.x]) || mieux
      for (const bloc of blocsDe(k)) for (const sens of [1, -1]) {
        const l = ici.lignes[rangeeDe[k]], pris = new Set(bloc)
        let i = l.indexOf(k) + sens
        while (pris.has(l[i])) i += sens
        if (l[i] === undefined) continue
        const voisine = l[i], delta = ici.x[voisine] + largeur[voisine] / 2 - ici.x[k] - largeur[k] / 2 + sens * 2
        mieux = essayer(deplacer(ici, bloc, delta, 0)) || mieux
      }
    }
    return mieux
  }
  // Un second départ, qui ne doit rien aux passes précédentes : on déroule la
  // famille de proche en proche, ascendants, puis soi, puis descendants. Partir de
  // deux endroits évite qu'un ajout ne fasse basculer tout l'arbre.
  const deroule = () => {
    const neuf = rangees.map(() => []), vus = new Set()
    const visiter = (k) => {
      if (vus.has(k)) return
      vus.add(k)
      parentsDuGroupe[k].forEach(visiter)
      neuf[rangeeDe[k]].push(k)
      for (const u of sortantes[k]) unions[u].aines.concat(unions[u].enfants).forEach(e => visiter(groupeDe[e]))
    }
    rangees.flat().forEach(visiter)
    return neuf
  }
  const chercher = (lignes, qui = membres, x = new Float64Array(G)) => {
    ici = evaluer(lignes, qui, x)
    essais = Math.max(20, Math.round(EFFORT / ids.length))
    while (essais > 0 && (raccourcir() || polir()));
    return ici
  }
  const moindre = (a, b) => a.cout <= b.cout ? a : b
  const trouve = moindre(chercher(rangees), chercher(deroule()))
  // Le reflet d'un bon placement est aussi bon ; seul l'ordre des naissances les
  // distingue. Sans cette comparaison, un ajout pourrait retourner tout l'arbre.
  const reflet = chercher(trouve.lignes.map(l => l.slice().reverse()), trouve.qui.map(m => m.slice().reverse()), trouve.x.map((v, k) => -v - largeur[k]))
  ici = moindre(trouve, reflet)
  const out = {}
  genLevels.forEach((g, r) => { out[g] = ici.lignes[r].map(k => ici.qui[k].map(n => ids[n])) })
  return out
}
