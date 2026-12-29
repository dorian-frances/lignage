import { describe, it, expect } from 'vitest'
import { layoutTree, liensArbre, NODE_W } from '../src/tree.js'
import { parentsOf, childrenOf, partnersOf } from '../src/model.js'

// Une famille en notation courte : « enfant: père mère année ».
function famille(texte) {
  const people = new Map(), events = []
  const p = (id, birth = null) => { const q = people.get(id) || { id, name: id, birth: null }; if (birth) q.birth = birth; people.set(id, q); return id }
  for (const l of texte.trim().split('\n')) {
    const [enfant, reste] = l.trim().split(': '), [pere, mere, an] = reste.split(' ')
    p(pere); p(mere); p(enfant, an)
    events.push({ id: 'n' + enfant, type: 'naissance', date: an, title: enfant, parts: [[enfant, 'enfant'], [pere, 'père'], [mere, 'mère']] })
  }
  return { people: [...people.values()], events, places: [] }
}
const placer = (s) => layoutTree(s.people, { parentsOf: id => parentsOf(s, id), childrenOf: id => childrenOf(s, id), spousesOf: id => partnersOf(s, id) })
const traits = (s) => { const { pos } = placer(s); return Object.fromEntries(liensArbre(pos, s.events).descentes.map(d => [d.enfant, Math.abs(d.de.x - d.vers.x)])) }
const rangee = (s, ids) => { const { pos } = placer(s); return [...ids].sort((a, b) => pos[a].x - pos[b].x) }

// Carole a eu des enfants de deux hommes ; son frère n'a que ses parents pour le
// retenir. Pour éviter un croisement, l'arbre rejetait ce frère à l'autre bout, et
// tirait un trait d'un bord à l'autre.
const DEUX_BRANCHES = `
  yolaine: joseph odette 1943
  annemarie: joseph odette 1946
  sylvain: joseph odette 1947
  olivier: michel yolaine 1964
  benoit: michel yolaine 1970
  loic: alain annemarie 1972
  jocelyn: sylvain gislhaine 1970
  floriane: sylvain gislhaine 1975
  charles: giuseppe maria 1938
  cecilia: giovanni rosa 1945
  carole: charles cecilia 1970
  fabrice: charles cecilia 1974
  guillaume: dominique josephe 1968
  lorraine: olivier frederique 1990
  antoine: olivier frederique 1992
  remy: olivier dominiqueS 1994
  nicolas: olivier dominiqueS 1996
  nell: benoit sara 1995
  prune: benoit sara 1997
  ines: benoit jessica 2017
  olivia: loic geraldine 2012
  agatha: loic geraldine 2013
  corentin: patrick floriane 2004
  damien: jocelyn carole 1995
  dorian: jocelyn carole 1999
  marie: guillaume carole 2003
`

describe('ordre des rangées', () => {
  it('préfère croiser deux traits courts à tirer un trait d’un bord à l’autre', () => {
    const t = traits(famille(DEUX_BRANCHES))
    expect(t.carole).toBeLessThan(2 * NODE_W)
    expect(t.fabrice).toBeLessThan(4 * NODE_W)
    expect(Math.max(...Object.values(t))).toBeLessThan(6 * NODE_W)
  })
  it('mais ne croise rien quand il n’y a rien à y gagner', () => {
    const fratrie = (k, pere, mere) => [0, 1, 2, 3].map(i => `${k}${i}: ${pere} ${mere} ${1950 + i}`).join('\n')
    const s = famille([fratrie('a', 'p', 'm'), fratrie('b', 'q', 'n'), fratrie('c', 'r', 'o'), 'e: c2 b3 1990', 'f: c3 a2 1990'].join('\n'))
    expect(placer(s).croisements).toBe(0)
  })
  it('range les frères et sœurs de l’aîné au cadet, quel que soit l’ordre de saisie', () => {
    const texte = 'c: p m 1960\na: p m 1940\nb: p m 1950'
    expect(rangee(famille(texte), ['a', 'b', 'c'])).toEqual(['a', 'b', 'c'])
    const s = famille(DEUX_BRANCHES)
    expect(rangee(s, ['yolaine', 'annemarie', 'sylvain'])).toEqual(['yolaine', 'annemarie', 'sylvain'])
    expect(rangee(s, ['olivier', 'benoit'])).toEqual(['olivier', 'benoit'])
  })
  it('un ajout ne retourne pas l’arbre', () => {
    const ordreDe = (s) => rangee(s, ['yolaine', 'annemarie', 'sylvain', 'charles', 'dominique'])
    const reference = ordreDe(famille(DEUX_BRANCHES))
    for (const ajout of ['jessica: zoe zack 1975', 'sara: zoe zack 1970', 'frederique: zoe zack 1965', 'zoe: remy lou 2020', 'zoe: damien lou 2022', 'zoe: nell lou 2020', 'zoe: olivia lou 2020']) {
      expect([ajout, ...ordreDe(famille(DEUX_BRANCHES + ajout))]).toEqual([ajout, ...reference])
    }
  })
  it('n’oublie ni ne superpose personne, et garde les conjoints voisins', () => {
    const s = famille(DEUX_BRANCHES), { pos } = placer(s)
    expect(Object.keys(pos)).toHaveLength(s.people.length)
    const parRangee = new Map()
    for (const p of Object.values(pos)) parRangee.set(p.y, [...(parRangee.get(p.y) || []), p])
    for (const r of parRangee.values()) r.map(p => p.x).sort((a, b) => a - b).reduce((a, b) => { expect(b - a).toBeGreaterThanOrEqual(NODE_W); return b })
    for (const [a, b] of [['jocelyn', 'carole'], ['carole', 'guillaume'], ['olivier', 'frederique'], ['sylvain', 'gislhaine']]) {
      expect(Math.abs(pos[a].x - pos[b].x)).toBeLessThan(1.5 * NODE_W)
    }
  })
  it('donne toujours le même arbre pour les mêmes données', () => {
    expect(placer(famille(DEUX_BRANCHES)).pos).toEqual(placer(famille(DEUX_BRANCHES)).pos)
  })
})
