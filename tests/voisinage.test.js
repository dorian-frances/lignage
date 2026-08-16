import { describe, it, expect } from 'vitest'
import { voisinage, disposerVoisinage, cle, NOEUDS_MAX } from '../src/voisinage.js'

const personne = (id, name) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null })

// Dorian, ses parents, sa sœur ; la naissance a lieu à Lyon.
const etat = () => ({
  people: [personne('moi', 'Dorian'), personne('pere', 'Jean'), personne('mere', 'Marie'), personne('soeur', 'Léa'), personne('loin', 'Inconnue')],
  places: [{ id: 'lyon', name: 'Lyon', region: 'Rhône' }],
  events: [
    { id: 'n1', type: 'naissance', date: '1992-04-17', place: 'lyon', parts: [['moi', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Dorian' },
    { id: 'n2', type: 'naissance', date: '1995-02-01', place: 'lyon', parts: [['soeur', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Léa' }
  ]
})

const noms = (g) => g.noeuds.map(n => n.name).sort()

describe('voisinage d’une personne', () => {
  it('atteint les parents en un saut, l’événement les reliant compris', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    expect(noms(g)).toEqual(['Dorian', 'Jean', 'Lyon', 'Marie', 'naissance de Dorian'])
  })

  it('atteint la fratrie en deux sauts', () => {
    // C'est la raison d'être du comptage en sauts : à compter les arêtes,
    // une sœur serait à quatre et resterait hors de portée.
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    expect(noms(g)).toContain('Léa')
    expect(g.noeuds.find(n => n.name === 'Léa').anneau).toBe(2)
  })

  it('situe l’événement à mi-chemin entre deux personnes', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    expect(g.noeuds.find(n => n.name === 'naissance de Dorian').anneau).toBe(0.5)
    expect(g.noeuds.find(n => n.name === 'Jean').anneau).toBe(1)
  })

  it('n’atteint jamais une personne sans aucun événement', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 3)
    expect(noms(g)).not.toContain('Inconnue')
  })

  it('place la racine à distance zéro', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    expect(g.racine).toBe(cle('person', 'moi'))
    expect(g.noeuds.find(n => n.cle === g.racine).distance).toBe(0)
  })
})

describe('voisinage des autres entités', () => {
  it('part d’un événement et atteint ses participants et son lieu', () => {
    const g = voisinage(etat(), { kind: 'event', id: 'n1' }, 1)
    expect(noms(g)).toContain('Jean')
    expect(noms(g)).toContain('Lyon')
  })

  it('part d’un lieu et atteint ce qui s’y est passé', () => {
    const g = voisinage(etat(), { kind: 'place', id: 'lyon' }, 1)
    expect(noms(g)).toContain('naissance de Dorian')
    expect(noms(g)).toContain('naissance de Léa')
  })
})

describe('arêtes', () => {
  it('porte le rôle sur le lien entre une personne et un événement', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    const lien = g.aretes.find(a => [a.a, a.b].includes(cle('person', 'pere')))
    expect(lien.label).toBe('père')
  })

  it('ne compte jamais deux fois la même arête', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 3)
    const paires = g.aretes.map(a => [a.a, a.b].sort().join('|'))
    expect(new Set(paires).size).toBe(paires.length)
  })

  it('écarte les arêtes dont une extrémité est hors du voisinage', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'moi' }, 1)
    const cles = new Set(g.noeuds.map(n => n.cle))
    g.aretes.forEach(a => {
      expect(cles.has(a.a)).toBe(true)
      expect(cles.has(a.b)).toBe(true)
    })
  })
})

describe('garde-fous', () => {
  it('s’arrête avant de devenir illisible et le signale', () => {
    const people = Array.from({ length: 80 }, (_, i) => personne('p' + i, 'P' + i))
    const s = {
      people,
      places: [],
      events: [{ id: 'foule', type: 'mariage', date: '1900-01-01', place: null, parts: people.map(p => [p.id, 'témoin']), title: 'foule' }]
    }
    const g = voisinage(s, { kind: 'person', id: 'p0' }, 2)
    expect(g.tronque).toBe(true)
    expect(g.noeuds.length).toBeLessThanOrEqual(NOEUDS_MAX)
  })

  it('ne plante pas sur une entité sans aucun lien', () => {
    const g = voisinage(etat(), { kind: 'person', id: 'loin' }, 3)
    expect(g.noeuds).toHaveLength(1)
    expect(g.aretes).toEqual([])
  })

  it('ne boucle pas sur un cycle', () => {
    const s = etat()
    // deux personnes reliées par deux événements distincts : le parcours revient
    s.events.push({ id: 'm1', type: 'mariage', date: '1990-01-01', place: 'lyon', parts: [['pere', 'époux'], ['mere', 'épouse']], title: 'mariage' })
    expect(() => voisinage(s, { kind: 'person', id: 'moi' }, 3)).not.toThrow()
  })
})

describe('disposition en anneaux', () => {
  const g = () => voisinage(etat(), { kind: 'person', id: 'moi' }, 2)

  it('centre la racine', () => {
    const pos = disposerVoisinage(g())
    expect(pos[g().racine]).toEqual({ x: 0, y: 0, distance: 0 })
  })

  it('pose les événements à mi-rayon, entre les cercles de personnes', () => {
    // `pas` large : le terme proportionnel domine le plancher qui empêche le
    // premier anneau de chevaucher la carte centrale.
    const pos = disposerVoisinage(g(), { pas: 300 })
    const rayon = (k) => Math.round(Math.hypot(pos[k].x, pos[k].y))
    expect(rayon(cle("event", "n1"))).toBe(150)
    expect(rayon(cle('person', 'pere'))).toBe(300)
  })

  it('donne une position à chaque nœud', () => {
    const graphe = g()
    const pos = disposerVoisinage(graphe)
    graphe.noeuds.forEach(n => expect(pos[n.cle]).toBeDefined())
  })

  it('ne superpose pas deux nœuds d’un même anneau', () => {
    const graphe = voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
    const pos = disposerVoisinage(graphe)
    const anneau = graphe.noeuds.filter(n => n.anneau === 1).map(n => pos[n.cle])
    const vus = new Set(anneau.map(p => Math.round(p.x) + ',' + Math.round(p.y)))
    expect(vus.size).toBe(anneau.length)
  })
})

describe('un lieu ne se traverse pas', () => {
  it('affiche le lieu sans passer par lui pour atteindre d’autres personnes', () => {
    const s = etat()
    // Une personne dont le seul rapport avec Dorian est d'être née à Lyon
    s.people.push(personne('etranger', 'Étranger'))
    s.events.push({ id: 'n3', type: 'naissance', date: '1900-01-01', place: 'lyon', parts: [['etranger', 'enfant']], title: 'naissance de l’Étranger' })
    const g = voisinage(s, { kind: 'person', id: 'moi' }, 3)
    expect(noms(g)).toContain('Lyon')
    expect(noms(g)).not.toContain('Étranger')
  })

  it('part malgré tout d’un lieu quand c’est lui qu’on regarde', () => {
    const g = voisinage(etat(), { kind: 'place', id: 'lyon' }, 1)
    expect(noms(g)).toContain('naissance de Dorian')
  })
})

describe('les anneaux se dilatent pour contenir leurs cartes', () => {
  const graphe = () => voisinage(etat(), { kind: 'person', id: 'moi' }, 2)
  const rayon = (pos, k) => Math.hypot(pos[k].x, pos[k].y)

  it('élargit un anneau chargé de libellés longs', () => {
    // Un anneau à un seul nœud ne prouverait rien : il faut de quoi saturer la
    // circonférence.
    const foule = Array.from({ length: 9 }, (_, i) => personne('x' + i, 'Témoin ' + i))
    const s = {
      people: [personne('moi', 'Dorian'), ...foule],
      places: [],
      events: [{ id: 'm', type: 'mariage', date: '1900-01-01', place: null, parts: [['moi', 'époux'], ...foule.map(p => [p.id, 'témoin'])], title: 'mariage' }]
    }
    const g = voisinage(s, { kind: 'person', id: 'moi' }, 1)
    const k = g.noeuds.find(n => n.anneau === 1).cle
    expect(rayon(disposerVoisinage(g, { largeurDe: () => 300 }), k))
      .toBeGreaterThan(rayon(disposerVoisinage(g, { largeurDe: () => 20 }), k))
  })

  it('ne laisse jamais un anneau dépasser le suivant', () => {
    const g = graphe()
    const pos = disposerVoisinage(g, { largeurDe: () => 200 })
    const parAnneau = {}
    g.noeuds.filter(n => n.anneau > 0).forEach(n => { parAnneau[n.anneau] = rayon(pos, n.cle) })
    const anneaux = Object.keys(parAnneau).map(Number).sort((a, b) => a - b)
    anneaux.slice(1).forEach((a, i) => {
      expect(parAnneau[a]).toBeGreaterThan(parAnneau[anneaux[i]])
    })
  })
})
