import { describe, it, expect } from 'vitest'
import { layoutTree, liensArbre, compterCroisements, repartir, empreinte, touche, emprise, NODE_W, NODE_H } from '../src/tree.js'
import { parentsOf, childrenOf, partnersOf, vitalsIndex } from '../src/model.js'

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
    expect(Math.abs(pos.pere.x - pos.mere.x)).toBeLessThanOrEqual(NODE_W + 60)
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
    expect(ecart('carole', 'jocelyn')).toBeLessThanOrEqual(NODE_W + 60)
    expect(ecart('carole', 'guillaume')).toBeLessThanOrEqual(NODE_W + 60)
  })

  it('fait descendre chaque enfant d’entre ses propres parents', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const { descentes } = liensArbre(pos, s.events)
    const centre = (id) => pos[id].x + NODE_W / 2
    const depart = (enfant) => descentes.find(d => d.enfant === enfant).de.x
    const entre = (x, a, b) => x > Math.min(centre(a), centre(b)) && x < Math.max(centre(a), centre(b))
    expect(entre(depart('dorian'), 'jocelyn', 'carole')).toBe(true)
    expect(entre(depart('marie'), 'guillaume', 'carole')).toBe(true)

    // Surtout : le départ ne doit jamais surplomber la carte d'un tiers, sans
    // quoi l'enfant paraît descendre de la mauvaise personne.
    const surLaCarteDe = (x, id) => x > pos[id].x && x < pos[id].x + NODE_W
    expect(surLaCarteDe(depart('marie'), 'jocelyn')).toBe(false)
    expect(surLaCarteDe(depart('dorian'), 'guillaume')).toBe(false)
  })

  it('ne relie jamais les deux partenaires entre eux', () => {
    const s = deuxUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const { unions } = liensArbre(pos, s.events)
    expect(unions.map(u => u.cle).sort()).toEqual(['carole|guillaume', 'carole|jocelyn'])
    // Voisins tous les deux : aucun trait n'enjambe la carte du milieu.
    expect(unions.every(u => !u.arc)).toBe(true)
  })
})

// Le cas de Benoit : quatre unions. Deux partenaires seulement peuvent être ses
// voisins ; les enfants des autres paraissaient descendre d'une tierce personne.
const quatreUnions = () => {
  const meres = ['astrid', 'sara', 'jessica', 'valerie']
  return {
    people: ['benoit', ...meres, ...meres.map(m => 'enfant-' + m)].map(id => personne(id, id)),
    places: [],
    events: meres.map(m => ({ id: 'n-' + m, type: 'naissance', date: null, place: null, parts: [['enfant-' + m, 'enfant'], ['benoit', 'père'], [m, 'mère']], title: m }))
  }
}

describe('plus de deux unions pour une même personne', () => {
  it('fait descendre l’enfant d’une union éloignée de sous sa mère, jamais d’une autre', () => {
    const s = quatreUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    const { unions, descentes } = liensArbre(pos, s.events)
    expect(unions.filter(u => u.arc)).toHaveLength(2)
    for (const d of descentes) {
      const mere = d.parents[1]
      for (const autre of ['astrid', 'sara', 'jessica', 'valerie'].filter(m => m !== mere)) {
        expect(d.de.x > pos[autre].x && d.de.x < pos[autre].x + NODE_W).toBe(false)
      }
    }
  })

  it('range chaque enfant sous sa propre mère', () => {
    const s = quatreUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    for (const u of liensArbre(pos, s.events).unions.filter(u => u.arc)) {
      const mere = u.a === 'benoit' ? u.b : u.a
      expect(Math.abs(pos['enfant-' + mere].x - pos[mere].x)).toBeLessThan(NODE_W / 2)
    }
  })

  it('fait passer l’union éloignée au-dessus des cartes', () => {
    const s = quatreUnions()
    const { pos } = layoutTree(s.people, helpers(s))
    for (const u of liensArbre(pos, s.events).unions.filter(u => u.arc)) expect(u.haut).toBeLessThan(pos.benoit.y)
  })
})

// La configuration de la capture : deux fratries issues de deux couples
// distincts, et Carole (branche de droite) unie à Jocelyn (branche de gauche).
// Sans minimisation, Carole et Jocelyn se retrouvent du mauvais côté et leurs
// traits vers leurs parents respectifs se croisent.
const deuxBranches = () => ({
  people: [
    personne('sylvain', 'Sylvain'), personne('gyslaine', 'Gyslaine'),
    personne('cecile', 'Cécile'), personne('jeancharles', 'Jean-Charles'),
    personne('floriane', 'Floriane', '1975-01-01'),
    personne('jocelyn', 'Jocelyn', '1970-01-01'),
    personne('carole', 'Carole', '1970-06-01'),
    personne('guillaume', 'Guillaume'),
    personne('dorian', 'Dorian', '1999-12-11'),
    personne('damien', 'Damien', '1995-01-01'),
    personne('marie', 'Marie', '2026-01-01')
  ],
  places: [],
  events: [
    { id: 'a1', type: 'naissance', date: '1975-01-01', place: null, parts: [['floriane', 'enfant'], ['sylvain', 'père'], ['gyslaine', 'mère']], title: 'a1' },
    { id: 'a2', type: 'naissance', date: '1970-01-01', place: null, parts: [['jocelyn', 'enfant'], ['sylvain', 'père'], ['gyslaine', 'mère']], title: 'a2' },
    { id: 'b1', type: 'naissance', date: '1970-06-01', place: null, parts: [['carole', 'enfant'], ['jeancharles', 'père'], ['cecile', 'mère']], title: 'b1' },
    { id: 'c1', type: 'naissance', date: '1999-12-11', place: null, parts: [['dorian', 'enfant'], ['jocelyn', 'père'], ['carole', 'mère']], title: 'c1' },
    { id: 'c2', type: 'naissance', date: '1995-01-01', place: null, parts: [['damien', 'enfant'], ['jocelyn', 'père'], ['carole', 'mère']], title: 'c2' },
    { id: 'c3', type: 'naissance', date: '2026-01-01', place: null, parts: [['marie', 'enfant'], ['guillaume', 'père'], ['carole', 'mère']], title: 'c3' }
  ]
})

describe('minimisation des croisements', () => {
  it('ne laisse aucun croisement sur la configuration à deux branches', () => {
    const s = deuxBranches()
    const { croisements } = layoutTree(s.people, helpers(s))
    expect(croisements).toBe(0)
  })

  it('place chaque enfant du côté de ses propres parents', () => {
    const s = deuxBranches()
    const { pos } = layoutTree(s.people, helpers(s))
    // L'ordre de Jocelyn et Carole reflète celui de leurs parents, dans un sens ou
    // dans l'autre : c'est l'aîné à gauche (Jocelyn, puis Floriane) qui en décide.
    const parentsDeJocelynAGauche = Math.max(pos.sylvain.x, pos.gyslaine.x) < Math.min(pos.cecile.x, pos.jeancharles.x)
    expect(pos.jocelyn.x < pos.carole.x).toBe(parentsDeJocelynAGauche)
    expect(pos.jocelyn.x).toBeLessThan(pos.floriane.x)
  })

  it('garde Carole entre ses deux partenaires', () => {
    const s = deuxBranches()
    const { pos } = layoutTree(s.people, helpers(s))
    const xs = [pos.jocelyn.x, pos.carole.x, pos.guillaume.x]
    expect(Math.min(...xs)).not.toBe(pos.carole.x)
    expect(Math.max(...xs)).not.toBe(pos.carole.x)
  })

  it('fait mieux que l’ordre de départ', () => {
    const s = deuxBranches()
    // Ordre initial délibérément croisé, tel qu'il sortait avant la minimisation
    const initial = {
      0: [['sylvain', 'gyslaine'], ['cecile', 'jeancharles']],
      1: [['floriane'], ['guillaume', 'carole', 'jocelyn']],
      2: [['marie'], ['dorian'], ['damien']]
    }
    const avant = compterCroisements(initial, [0, 1, 2], (id) => {
      const e = s.events.find(x => x.parts.some(p => p[0] === id && p[1] === 'enfant'))
      return e ? e.parts.filter(p => p[1] === 'père' || p[1] === 'mère').map(p => p[0]) : []
    })
    expect(avant).toBeGreaterThan(0)
    expect(layoutTree(s.people, helpers(s)).croisements).toBeLessThan(avant)
  })
})

describe('positions', () => {
  const chevauche = (pos) => {
    const ps = Object.values(pos)
    return ps.some((a, i) => ps.slice(i + 1).some(b => a.y === b.y && Math.abs(a.x - b.x) < NODE_W))
  }

  it('ne superpose jamais deux cartes', () => {
    for (const s of [sansMariage(), deuxUnions(), deuxBranches(), quatreUnions()]) {
      expect(chevauche(layoutTree(s.people, helpers(s)).pos)).toBe(false)
    }
  })

  it('centre les parents au-dessus de leurs enfants', () => {
    const s = sansMariage()
    s.people.push(personne('soeur', 'Léa', '1995-01-01'))
    s.events.push({ id: 'n2', type: 'naissance', date: '1995-01-01', place: null, parts: [['soeur', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'n' })
    const { pos } = layoutTree(s.people, helpers(s))
    expect(pos.pere.x + pos.mere.x).toBeCloseTo(pos.moi.x + pos.soeur.x, -1)
  })

  it('place une souche juste au-dessus de ses enfants, pas tout en haut', () => {
    // Côté père on remonte d'une génération de plus : les parents de la mère
    // doivent rester à un seul rang d'elle.
    const s = sansMariage()
    s.people.push(...['gp', 'agp', 'gm'].map(id => personne(id, id)))
    s.events.push(
      { id: 'a', type: 'naissance', date: null, place: null, parts: [['pere', 'enfant'], ['gp', 'père']], title: 'a' },
      { id: 'b', type: 'naissance', date: null, place: null, parts: [['gp', 'enfant'], ['agp', 'père']], title: 'b' },
      { id: 'c', type: 'naissance', date: null, place: null, parts: [['mere', 'enfant'], ['gm', 'mère']], title: 'c' }
    )
    const { gen } = layoutTree(s.people, helpers(s))
    expect(gen.gm).toBe(gen.mere - 1)
  })

  it('répartit au plus près des souhaits sans violer les écarts', () => {
    expect(repartir([0, 100, 300], [50, 50], [1, 1, 1])).toEqual([0, 100, 300])
    // Deux groupes veulent la même place : ils se la partagent également.
    expect(repartir([100, 100], [50], [1, 1])).toEqual([75, 125])
  })
})

describe('liens de l’arbre', () => {
  const lier = (s) => liensArbre(layoutTree(s.people, helpers(s)).pos, s.events)

  it('relie parents et enfant sans qu’aucun mariage soit saisi', () => {
    // Le défaut d’origine : les liens n’étaient tracés que sous un couple marié
    const { unions, descentes } = lier(sansMariage())
    expect(unions).toHaveLength(1)
    expect(unions[0].eventId).toBe(null)
    expect(descentes.map(d => d.eventId)).toEqual(['n1'])
  })

  it('ne double pas l’union quand le couple est à la fois marié et parent, et retient le mariage', () => {
    const s = sansMariage()
    s.events.push({ id: 'm1', type: 'mariage', date: '1990-01-01', place: null, parts: [['pere', 'époux'], ['mere', 'épouse']], title: 'm' })
    const { unions } = lier(s)
    expect(unions).toHaveLength(1)
    expect(unions[0]).toMatchObject({ eventId: 'm1', date: '1990-01-01' })
  })

  it('rattache aussi un enfant à un parent unique', () => {
    const s = sansMariage()
    s.events = [{ id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'enfant'], ['mere', 'mère']], title: 'n' }]
    const { pos } = layoutTree(s.people, helpers(s))
    const { unions, descentes } = liensArbre(pos, s.events)
    expect(unions).toEqual([])
    expect(descentes[0].de).toEqual({ x: pos.mere.x + NODE_W / 2, y: pos.mere.y + NODE_H })
  })

  it('ne trace rien quand les rôles sont restés à « sujet »', () => {
    const s = sansMariage()
    s.events = [{ id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'sujet'], ['pere', 'sujet'], ['mere', 'sujet']], title: 'n' }]
    expect(lier(s)).toEqual({ unions: [], descentes: [] })
  })

  it('ignore un participant absent de la mise en page sans planter', () => {
    const s = sansMariage()
    s.events.push({ id: 'n2', type: 'naissance', date: '2000-01-01', place: null, parts: [['fantome', 'enfant'], ['pere', 'père']], title: 'n' })
    expect(() => lier(s)).not.toThrow()
  })
})

it('place une lignée de vingt générations, saisie de l’enfant vers l’ancêtre', () => {
  const ids = Array.from({ length: 20 }, (_, i) => 'g' + i)
  const s = { people: ids.map(id => personne(id, id)), places: [], events: ids.slice(1).map((pere, i) => ({ id: 'n' + i, type: 'naissance', date: null, place: null, title: 'n', parts: [[ids[i], 'enfant'], [pere, 'père']] })) }
  const { pos, generations } = layoutTree(s.people, helpers(s))
  expect(generations).toBe(20)
  ids.slice(1).forEach((pere, i) => expect(pos[pere].y).toBeLessThan(pos[ids[i]].y))
})

describe('ne recalculer et ne dessiner que le nécessaire', () => {
  const s = sansMariage()
  const cle = (x) => empreinte(x.people, x.events, vitalsIndex(x.events))
  const avec = (champs) => ({ ...s, events: s.events.map(e => ({ ...e, ...champs })) })
  it('une note, un lieu ou un titre ne replacent pas l’arbre', () => {
    expect(cle(avec({ note: 'relu', place: 'lyon', title: 'autre', doute: '?' }))).toBe(cle(s))
  })
  it('un parent retiré, une date de naissance ou une personne de plus, si', () => {
    expect(cle(avec({ parts: s.events[0].parts.slice(0, 2) }))).not.toBe(cle(s))
    expect(cle(avec({ date: '1993-01-01' }))).not.toBe(cle(s))
    expect(cle({ ...s, people: s.people.concat([personne('x', 'X')]) })).not.toBe(cle(s))
  })
  it('un trait qui traverse l’écran se dessine même si ses deux bouts sont dehors', () => {
    const ecran = { x: 0, y: 0, w: 100, h: 100 }
    expect(touche(emprise({ de: { x: -500, y: 50 }, vers: { x: 500, y: 60 } }), ecran)).toBe(true)
    expect(touche(emprise({ de: { x: -500, y: 50 }, vers: { x: -200, y: 60 } }), ecran)).toBe(false)
  })
})

it('compte les croisements comme on les compterait un par un', () => {
  // Départs confondus et arrivées mêlées : l’enfant k descend du parent `de[k]`.
  let graine = 7
  const hasard = (n) => (graine = (graine * 48271) % 2147483647) % n
  for (let essai = 0; essai < 30; essai++) {
    const de = Array.from({ length: 12 }, () => hasard(6))
    const ordre = { 0: Array.from({ length: 6 }, (_, i) => ['p' + i]), 1: de.map((_, k) => ['e' + k]) }
    let attendu = 0
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (de[i] > de[j]) attendu++
    expect(compterCroisements(ordre, [0, 1], id => id[0] === 'e' ? ['p' + de[+id.slice(1)]] : [])).toBe(attendu)
  }
})
