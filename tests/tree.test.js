import { describe, it, expect } from 'vitest'
import { layoutTree, treePaths, NODE_W } from '../src/tree.js'
import { parentsOf, childrenOf, partnersOf } from '../src/model.js'

const personne = (id, name, birth = null) => ({ id, name, birth, sex: null, bp: null, death: null, dp: null, job: null })

const helpers = (state) => ({
  parentsOf: (id) => parentsOf(state, id),
  childrenOf: (id) => childrenOf(state, id),
  spousesOf: (id) => partnersOf(state, id)
})

// Une naissance saisie à la main, sans mariage entre les parents : le cas qui
// ne produisait aucun trait dans l'arbre.
const sansMariage = () => ({
  people: [personne('moi', 'Dorian', '1992-04-17'), personne('pere', 'Jean', '1960-01-01'), personne('mere', 'Marie', '1962-01-01')],
  places: [],
  events: [
    { id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'n' }
  ]
})

describe('mise en page de l’arbre', () => {
  it('place l’enfant une génération sous ses parents', () => {
    const s = sansMariage()
    const { pos, generations } = layoutTree(s.people, helpers(s))
    expect(generations).toBe(2)
    expect(pos.pere.y).toBe(pos.mere.y)
    expect(pos.moi.y).toBeGreaterThan(pos.pere.y)
  })

  it('place les deux parents côte à côte, même sans mariage', () => {
    const s = sansMariage()
    const { pos } = layoutTree(s.people, helpers(s))
    expect(Math.abs(pos.pere.x - pos.mere.x)).toBeLessThanOrEqual(NODE_W + 40)
  })

  it('donne une position à toute personne, même isolée', () => {
    const s = sansMariage()
    s.people.push(personne('isole', 'Sans lien'))
    const { pos } = layoutTree(s.people, helpers(s))
    expect(pos.isole).toBeDefined()
  })

  it('n’entre pas en boucle sur des données incohérentes', () => {
    const s = sansMariage()
    // une personne déclarée son propre parent ne doit pas bloquer le calcul
    s.events.push({ id: 'boucle', type: 'naissance', date: '1900-01-01', place: null, parts: [['pere', 'enfant'], ['pere', 'père']], title: 'x' })
    expect(() => layoutTree(s.people, helpers(s))).not.toThrow()
  })
})

// Carole a eu un enfant avec Jocelyn, puis un autre avec Guillaume.
// Elle est ici l'aînée des trois : un simple tri par date de naissance la
// placerait donc en bout de rangée, ce qui suffit à casser les tracés.
const deuxUnions = () => ({
  people: [
    personne('carole', 'Carole', '1961-01-01'),
    personne('jocelyn', 'Jocelyn', '1963-01-01'),
    personne('guillaume', 'Guillaume', '1967-01-01'),
    personne('dorian', 'Dorian', '1992-04-17'),
    personne('marie', 'Marie', '1999-06-02')
  ],
  places: [],
  events: [
    { id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['dorian', 'enfant'], ['jocelyn', 'père'], ['carole', 'mère']], title: 'n1' },
    { id: 'n2', type: 'naissance', date: '1999-06-02', place: null, parts: [['marie', 'enfant'], ['guillaume', 'père'], ['carole', 'mère']], title: 'n2' }
  ]
})

describe('unions multiples — un parent commun à deux couples', () => {
  it('place le parent commun entre ses deux partenaires', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const xs = [pos.jocelyn.x, pos.carole.x, pos.guillaume.x]
    // Carole ne doit jamais se retrouver à une extrémité : sinon un trait de
    // couple traverserait la carte de l'autre partenaire.
    expect(Math.min(...xs)).not.toBe(pos.carole.x)
    expect(Math.max(...xs)).not.toBe(pos.carole.x)
  })

  it('garde chaque couple adjacent', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const ecart = (a, b) => Math.abs(pos[a].x - pos[b].x)
    expect(ecart('carole', 'jocelyn')).toBeLessThanOrEqual(NODE_W + 40)
    expect(ecart('carole', 'guillaume')).toBeLessThanOrEqual(NODE_W + 40)
  })

  it('fait descendre chaque enfant d’entre ses propres parents', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const paths = treePaths(pos, s.events, { curved: false, isLit: () => true, hover: null })
    const centre = (id) => pos[id].x + NODE_W / 2
    const depart = (d) => parseFloat(d.slice(1).split(',')[0])
    const descentes = paths.filter(p => p.d.includes('V'))

    const versDorian = descentes.find(p => p.d.includes('H' + centre('dorian')))
    const versMarie = descentes.find(p => p.d.includes('H' + centre('marie')))
    expect(versDorian).toBeDefined()
    expect(versMarie).toBeDefined()

    const entre = (x, a, b) => x > Math.min(centre(a), centre(b)) && x < Math.max(centre(a), centre(b))
    expect(entre(depart(versDorian.d), 'jocelyn', 'carole')).toBe(true)
    expect(entre(depart(versMarie.d), 'guillaume', 'carole')).toBe(true)

    // Surtout : le départ ne doit jamais surplomber la carte d'un tiers, sans
    // quoi l'enfant paraît descendre de la mauvaise personne.
    const surLaCarteDe = (x, id) => x > pos[id].x && x < pos[id].x + NODE_W
    expect(surLaCarteDe(depart(versMarie.d), 'jocelyn')).toBe(false)
    expect(surLaCarteDe(depart(versDorian.d), 'guillaume')).toBe(false)
  })

  it('ne relie jamais les deux partenaires entre eux', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const paths = treePaths(pos, s.events, { curved: false, isLit: () => true, hover: null })
    const couples = paths.filter(p => p.d.includes('H') && !p.d.includes('V'))
    // Deux traits de couple exactement : Carole—Jocelyn et Carole—Guillaume
    expect(couples).toHaveLength(2)
    // Aucun ne doit enjamber la carte du milieu
    const largeur = (d) => {
      const [de, a] = d.split(' H')
      return Math.abs(parseFloat(a) - parseFloat(de.slice(1).split(',')[0]))
    }
    couples.forEach(c => expect(largeur(c.d)).toBeLessThanOrEqual(NODE_W))
  })
})

describe('tracés de l’arbre', () => {
  const tracer = (s) => {
    const { pos } = layoutTree(s.people, helpers(s))
    return treePaths(pos, s.events, { curved: false, isLit: () => true, hover: null })
  }

  it('relie parents et enfant sans qu’aucun mariage soit saisi', () => {
    // Le défaut d’origine : les liens n’étaient tracés que sous un couple marié
    expect(tracer(sansMariage()).length).toBeGreaterThanOrEqual(2)
  })

  it('trace un trait de couple entre les parents d’un même enfant', () => {
    const paths = tracer(sansMariage())
    // le trait de couple est le seul purement horizontal (« H » sans « V »)
    expect(paths.some(p => p.d.includes('H') && !p.d.includes('V'))).toBe(true)
  })

  it('ne double pas le trait quand le couple est à la fois marié et parent', () => {
    const s = sansMariage()
    s.events.push({ id: 'm1', type: 'mariage', date: '1990-01-01', place: null, parts: [['pere', 'époux'], ['mere', 'épouse']], title: 'm' })
    const couples = tracer(s).filter(p => p.d.includes('H') && !p.d.includes('V'))
    expect(couples).toHaveLength(1)
  })

  it('rattache aussi un enfant à un parent unique', () => {
    const s = sansMariage()
    s.events = [{ id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'enfant'], ['mere', 'mère']], title: 'n' }]
    expect(tracer(s).length).toBeGreaterThanOrEqual(1)
  })

  it('ne trace rien quand les rôles sont restés à « sujet »', () => {
    const s = sansMariage()
    s.events = [{ id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'sujet'], ['pere', 'sujet'], ['mere', 'sujet']], title: 'n' }]
    expect(tracer(s)).toEqual([])
  })

  it('ignore un participant absent de la mise en page sans planter', () => {
    const s = sansMariage()
    s.events.push({ id: 'n2', type: 'naissance', date: '2000-01-01', place: null, parts: [['fantome', 'enfant'], ['pere', 'père']], title: 'n' })
    expect(() => tracer(s)).not.toThrow()
  })
})
