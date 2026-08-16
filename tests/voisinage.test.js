import { describe, it, expect } from 'vitest'
import { voisinage, disposerVoisinage, liensDe, NOEUDS_MAX } from '../src/voisinage.js'

const personne = (id, name) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null })

// Trois générations : Dorian, ses parents, sa sœur, et un grand-père.
const etat = () => ({
  people: [
    personne('moi', 'Dorian'), personne('pere', 'Jean'), personne('mere', 'Marie'),
    personne('soeur', 'Léa'), personne('gp', 'Aïeul'), personne('loin', 'Inconnue')
  ],
  places: [{ id: 'lyon', name: 'Lyon', region: 'Rhône' }],
  events: [
    { id: 'n1', type: 'naissance', date: '1992-04-17', place: 'lyon', parts: [['moi', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Dorian' },
    { id: 'n2', type: 'naissance', date: '1995-02-01', place: 'lyon', parts: [['soeur', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Léa' },
    { id: 'n3', type: 'naissance', date: '1960-01-01', place: null, parts: [['pere', 'enfant'], ['gp', 'père']], title: 'naissance de Jean' }
  ]
})

const noms = (g) => g.noeuds.map(n => n.name).sort()

describe('liens d’une personne', () => {
  it('nomme chaque lien plutôt que de le laisser nu', () => {
    const l = liensDe(etat(), 'moi')
    expect(l.find(x => x.vers === 'pere').relation).toBe('parent')
    expect(l.find(x => x.vers === 'soeur').relation).toBe('fratrie')
  })

  it('appelle « union » deux parents d’un même enfant, mariés ou non', () => {
    expect(liensDe(etat(), 'pere').find(x => x.vers === 'mere').relation).toBe('union')
  })

  it('ne nomme jamais deux fois la même personne', () => {
    const l = liensDe(etat(), 'pere')
    expect(new Set(l.map(x => x.vers)).size).toBe(l.length)
  })
})

describe('voisinage d’une personne', () => {
  it('ne montre que des personnes — jamais un événement ni un lieu', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    expect(g.noeuds.every(n => n.kind === 'person')).toBe(true)
    expect(noms(g)).not.toContain('Lyon')
    expect(noms(g)).not.toContain('naissance de Dorian')
  })

  it('atteint parents et fratrie au premier degré', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    expect(noms(g)).toEqual(['Dorian', 'Jean', 'Léa', 'Marie'])
  })

  it('atteint le grand-père au deuxième degré', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    expect(noms(g)).toContain('Aïeul')
    expect(g.noeuds.find(n => n.name === 'Aïeul').distance).toBe(2)
  })

  it('porte sur chaque personne la nature de son lien', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    expect(g.noeuds.find(n => n.id === 'pere').relation).toBe('parent')
    expect(g.noeuds.find(n => n.id === 'soeur').relation).toBe('fratrie')
  })

  it('n’atteint jamais une personne sans aucun lien', () => {
    expect(noms(voisinage(etat(), { kind: 'person', id: 'moi' }, 3))).not.toContain('Inconnue')
  })

  it('conserve l’arête entre deux personnes déjà placées', () => {
    // Jean et Marie sont tous deux à un pas de Dorian ; leur union doit se voir
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    const entre = g.aretes.some(a => [a.a, a.b].sort().join() === ['mere', 'pere'].join())
    expect(entre).toBe(true)
  })
})

describe('voisinage depuis un événement ou un lieu', () => {
  it('donne d’abord les participants d’un événement, avec leur rôle', () => {
    const g = voisinage(etat(), { kind: 'event', id: 'n1' }, 1)
    expect(noms(g)).toContain('Jean')
    expect(g.noeuds.find(n => n.id === 'pere').relation).toBe('père')
  })

  it('donne les personnes qui ont vécu un événement sur un lieu', () => {
    const g = voisinage(etat(), { kind: 'place', id: 'lyon' }, 1)
    expect(noms(g)).toContain('Dorian')
    expect(noms(g)).toContain('Léa')
  })

  it('ne cite chaque personne qu’une fois, même présente à plusieurs événements', () => {
    const g = voisinage(etat(), { kind: 'place', id: 'lyon' }, 1)
    const ids = g.noeuds.filter(n => n.kind === 'person').map(n => n.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('garde-fous', () => {
  it('s’arrête avant de devenir illisible et le signale', () => {
    const enfants = Array.from({ length: 60 }, (_, i) => personne('e' + i, 'Enfant ' + i))
    const s = {
      people: [personne('pere', 'Père'), ...enfants],
      places: [],
      events: enfants.map((e, i) => ({
        id: 'n' + i, type: 'naissance', date: '19' + (10 + i) + '-01-01', place: null,
        parts: [[e.id, 'enfant'], ['pere', 'père']], title: 'n'
      }))
    }
    const g = voisinage(s, { kind: 'person', id: 'pere' }, 2)
    expect(g.tronque).toBe(true)
    expect(g.noeuds.length).toBeLessThanOrEqual(NOEUDS_MAX)
  })

  it('ne plante pas sur une personne sans aucun lien', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'loin' }, 3)
    expect(g.noeuds).toHaveLength(1)
    expect(g.aretes).toEqual([])
  })

  it('ne boucle pas sur un cycle', () => {
    expect(() => voisinage(etat(), { kind: 'person', id: 'moi' }, 3)).not.toThrow()
  })
})

describe('disposition en anneaux', () => {
  const g = () => voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
  const rayon = (pos, k) => Math.hypot(pos[k].x, pos[k].y)

  it('centre la racine', () => {
    expect(disposerVoisinage(g())[g().racine]).toEqual({ x: 0, y: 0, distance: 0 })
  })

  it('éloigne chaque degré du précédent', () => {
    const pos = disposerVoisinage(g(), { pas: 300 })
    expect(rayon(pos, 'pere')).toBeLessThan(rayon(pos, 'gp'))
  })

  it('donne une position à chaque nœud', () => {
    const graphe = g()
    const pos = disposerVoisinage(graphe)
    graphe.noeuds.forEach(n => expect(pos[n.cle]).toBeDefined())
  })

  it('ne superpose pas deux nœuds d’un même anneau', () => {
    const graphe = g()
    const pos = disposerVoisinage(graphe)
    const anneau = graphe.noeuds.filter(n => n.distance === 1).map(n => pos[n.cle])
    expect(new Set(anneau.map(p => Math.round(p.x) + ',' + Math.round(p.y))).size).toBe(anneau.length)
  })

  it('élargit un anneau chargé de libellés longs', () => {
    const foule = Array.from({ length: 9 }, (_, i) => personne('x' + i, 'Enfant ' + i))
    const s = {
      people: [personne('moi', 'Dorian'), ...foule],
      places: [],
      events: foule.map((e, i) => ({
        id: 'n' + i, type: 'naissance', date: '19' + (10 + i) + '-01-01', place: null,
        parts: [[e.id, 'enfant'], ['moi', 'père']], title: 'n'
      }))
    }
    const graphe = voisinage(s, { kind: 'person', id: 'moi' }, 1)
    const k = graphe.noeuds.find(n => n.distance === 1).cle
    expect(rayon(disposerVoisinage(graphe, { largeurDe: () => 300 }), k))
      .toBeGreaterThan(rayon(disposerVoisinage(graphe, { largeurDe: () => 20 }), k))
  })
})
