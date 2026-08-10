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
