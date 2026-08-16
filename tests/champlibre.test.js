import { describe, it, expect } from 'vitest'
import { aretesFamille, pointsArticulation, layoutChampLibre } from '../src/champlibre.js'

const personne = (id, name) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null })
const naissance = (id, enfant, pere, mere) => ({
  id, type: 'naissance', date: '1900-01-01', place: null,
  parts: [[enfant, 'enfant'], [pere, 'père'], [mere, 'mère']], title: 'n'
})

// Deux familles réunies par un seul mariage : Paul (Vasseur) épouse Suzanne
// (Delcourt). Retirer l'un des deux couperait l'arbre en deux.
const deuxBranches = () => ({
  people: ['emile', 'marguerite', 'paul', 'henri', 'jeanne', 'suzanne', 'bernard'].map(id => personne(id, id)),
  places: [],
  events: [
    naissance('n1', 'paul', 'emile', 'marguerite'),
    naissance('n2', 'suzanne', 'henri', 'jeanne'),
    naissance('n3', 'bernard', 'paul', 'suzanne')
  ]
})

describe('arêtes de la famille', () => {
  it('relie chaque enfant à ses deux parents', () => {
    const a = aretesFamille(deuxBranches())
    const paires = a.map(x => [x.a, x.b].sort().join('-'))
    expect(paires).toContain('emile-paul')
    expect(paires).toContain('marguerite-paul')
  })

  it('relie les parents entre eux par une union', () => {
    const a = aretesFamille(deuxBranches())
    expect(a.find(x => [x.a, x.b].sort().join('-') === 'paul-suzanne').nature).toBe('union')
  })

  it('écarte la fratrie : deux frères sont reliés par leurs parents', () => {
    const s = deuxBranches()
    s.people.push(personne('claire', 'claire'))
    s.events.push(naissance('n4', 'claire', 'paul', 'suzanne'))
    const paires = aretesFamille(s).map(x => [x.a, x.b].sort().join('-'))
    expect(paires).not.toContain('bernard-claire')
  })

  it('ne compte jamais deux fois la même arête', () => {
    const a = aretesFamille(deuxBranches())
    const paires = a.map(x => [x.a, x.b].sort().join('-'))
    expect(new Set(paires).size).toBe(paires.length)
  })
})

describe('points d’articulation', () => {
  const trouver = (s) => {
    const a = aretesFamille(s)
    return pointsArticulation(s.people.map(p => p.id), a)
  }

  it('désigne les personnes par qui deux branches se rejoignent', () => {
    const art = trouver(deuxBranches())
    expect(art.has('paul')).toBe(true)
    expect(art.has('suzanne')).toBe(true)
  })

  it('épargne les feuilles, dont le retrait ne coupe rien', () => {
    const art = trouver(deuxBranches())
    expect(art.has('emile')).toBe(false)
    expect(art.has('bernard')).toBe(false)
  })

  it('n’en trouve aucun dans un couple isolé', () => {
    const s = { people: [personne('a', 'a'), personne('b', 'b')], places: [], events: [] }
    expect(pointsArticulation(['a', 'b'], aretesFamille(s)).size).toBe(0)
  })

  it('désigne le pivot d’une chaîne', () => {
    // a — b — c : retirer b sépare a de c
    const s = {
      people: ['a', 'b', 'c'].map(id => personne(id, id)),
      places: [],
      events: [
        { id: 'n1', type: 'naissance', date: '1900-01-01', place: null, parts: [['b', 'enfant'], ['a', 'père']], title: 'n' },
        { id: 'n2', type: 'naissance', date: '1930-01-01', place: null, parts: [['c', 'enfant'], ['b', 'père']], title: 'n' }
      ]
    }
    const art = pointsArticulation(['a', 'b', 'c'], aretesFamille(s))
    expect([...art]).toEqual(['b'])
  })

  it('n’en trouve aucun dans un cycle', () => {
    // Deux enfants du même couple : le graphe boucle, rien ne le coupe
    const s = deuxBranches()
    s.people.push(personne('claire', 'claire'))
    s.events.push(naissance('n4', 'claire', 'paul', 'suzanne'))
    const art = pointsArticulation(s.people.map(p => p.id), aretesFamille(s))
    expect(art.has('bernard')).toBe(false)
    expect(art.has('claire')).toBe(false)
  })

  it('traite chaque composante séparément', () => {
    const s = deuxBranches()
    s.people.push(personne('isole', 'isolé'))
    const art = pointsArticulation(s.people.map(p => p.id), aretesFamille(s))
    expect(art.has('isole')).toBe(false)
  })

  it('ne déborde pas la pile sur une lignée profonde', () => {
    const n = 400
    const people = Array.from({ length: n }, (_, i) => personne('p' + i, 'p' + i))
    const events = Array.from({ length: n - 1 }, (_, i) => ({
      id: 'n' + i, type: 'naissance', date: '1900-01-01', place: null,
      parts: [['p' + (i + 1), 'enfant'], ['p' + i, 'père']], title: 'n'
    }))
    const s = { people, places: [], events }
    const art = pointsArticulation(people.map(p => p.id), aretesFamille(s))
    // tous sauf les deux extrémités
    expect(art.size).toBe(n - 2)
  })
})

describe('disposition en champ libre', () => {
  it('donne une position à chacun', () => {
    const s = deuxBranches()
    const { pos } = layoutChampLibre(s.people, aretesFamille(s), { iterations: 40 })
    s.people.forEach(p => expect(pos[p.id]).toBeDefined())
  })

  it('produit toujours le même dessin — aucun tirage au sort', () => {
    const s = deuxBranches()
    const a = layoutChampLibre(s.people, aretesFamille(s), { iterations: 40 }).pos
    const b = layoutChampLibre(s.people, aretesFamille(s), { iterations: 40 }).pos
    expect(a).toEqual(b)
  })

  it('rapproche les personnes liées et éloigne les autres', () => {
    const s = deuxBranches()
    const { pos } = layoutChampLibre(s.people, aretesFamille(s), { iterations: 300 })
    const d = (a, b) => Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y)
    // Bernard tient à ses parents ; ses grands-parents sont plus loin
    expect(d('bernard', 'paul')).toBeLessThan(d('bernard', 'emile'))
    expect(d('bernard', 'suzanne')).toBeLessThan(d('bernard', 'jeanne'))
  })

  it('ne superpose personne', () => {
    const s = deuxBranches()
    const { pos } = layoutChampLibre(s.people, aretesFamille(s), { iterations: 200 })
    const vus = new Set(Object.values(pos).map(p => Math.round(p.x) + ',' + Math.round(p.y)))
    expect(vus.size).toBe(s.people.length)
  })

  it('rapporte les points d’articulation avec la disposition', () => {
    const s = deuxBranches()
    const { articulations } = layoutChampLibre(s.people, aretesFamille(s), { iterations: 20 })
    expect(articulations.has('paul')).toBe(true)
  })

  it('ne plante pas sur un arbre vide', () => {
    const r = layoutChampLibre([], [], { iterations: 10 })
    expect(r.pos).toEqual({})
  })

  it('place une personne seule sans diverger', () => {
    const { pos } = layoutChampLibre([personne('seul', 'Seul')], [], { iterations: 50 })
    expect(Number.isFinite(pos.seul.x)).toBe(true)
    expect(Number.isFinite(pos.seul.y)).toBe(true)
  })
})

describe('échelle du dessin', () => {
  const etendue = (pos) => {
    const xs = Object.values(pos).map(p => p.x), ys = Object.values(pos).map(p => p.y)
    return { l: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  }

  it('reste dans l’ordre de grandeur du cadre demandé', () => {
    const s = deuxBranches()
    const { pos } = layoutChampLibre(s.people, aretesFamille(s), { largeur: 980, hauteur: 560 })
    const { l, h } = etendue(pos)
    // Le dessin est mis à l'échelle du cadre : trop large, il devient illisible
    expect(l).toBeLessThan(980 * 1.6)
    expect(h).toBeLessThan(560 * 1.6)
  })

  it('resserre le dessin quand on réduit le serrage', () => {
    const s = deuxBranches()
    const a = aretesFamille(s)
    const large = etendue(layoutChampLibre(s.people, a, { serrage: 1.2 }).pos)
    const serre = etendue(layoutChampLibre(s.people, a, { serrage: 0.4 }).pos)
    expect(serre.l).toBeLessThan(large.l)
  })
})
