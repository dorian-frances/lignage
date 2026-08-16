import { describe, it, expect } from 'vitest'
import { layoutFrise, anneeDecimale, pasDeGraduation, graduations, AGE_PRESUME_MAX } from '../src/frise.js'
import { vitalsIndex } from '../src/model.js'

const personne = (id, name) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null })
const le = (s) => new Date(s + 'T12:00:00')

// Deux générations, dont un défunt et une personne encore en vie.
const etat = () => ({
  people: [personne('grand', 'Aïeul'), personne('pere', 'Jean'), personne('moi', 'Dorian')],
  events: [
    { id: 'n0', type: 'naissance', date: '1900-01-01', place: null, parts: [['grand', 'enfant']], title: 'n' },
    { id: 'd0', type: 'décès', date: '1970-06-15', place: null, parts: [['grand', 'défunt']], title: 'd' },
    { id: 'n1', type: 'naissance', date: '1940-03-10', place: null, parts: [['pere', 'enfant'], ['grand', 'père']], title: 'n' },
    { id: 'n2', type: 'naissance', date: '1970-01-01', place: null, parts: [['moi', 'enfant'], ['pere', 'père']], title: 'n' },
    { id: 'm1', type: 'mariage', date: '1995-05-05', place: null, parts: [['moi', 'époux']], title: 'm' }
  ]
})

const disposer = (s = etat(), now = le('2026-01-01')) =>
  layoutFrise(s.people, s.events, { vitals: vitalsIndex(s.events), now })

describe('année décimale', () => {
  it('situe une date complète dans son année', () => {
    expect(anneeDecimale('1917-01-01')).toBeCloseTo(1917, 3)
    expect(anneeDecimale('1917-07-01')).toBeCloseTo(1917.5, 2)
  })

  it('ramène une date partielle au début de sa période', () => {
    expect(anneeDecimale('1917')).toBe(1917)
    expect(anneeDecimale('1917-01')).toBe(1917)
  })

  it('ne fabrique rien sans date', () => {
    expect(anneeDecimale(null)).toBe(null)
    expect(anneeDecimale('')).toBe(null)
  })
})

describe('graduations', () => {
  it('choisit un pas qui ne surcharge pas la frise', () => {
    expect(pasDeGraduation(10)).toBe(1)
    expect(pasDeGraduation(100)).toBe(10)
    expect(pasDeGraduation(300)).toBe(25)
  })

  it('n’en produit jamais plus d’une douzaine', () => {
    for (const etendue of [5, 37, 120, 480, 900]) {
      expect(graduations(1500, 1500 + etendue).length).toBeLessThanOrEqual(13)
    }
  })

  it('tombe sur des années rondes, au pas retenu', () => {
    // 56 ans d'étendue : le pas de 5 est le premier à tenir sous douze repères
    expect(graduations(1897, 1953)).toEqual([1900, 1905, 1910, 1915, 1920, 1925, 1930, 1935, 1940, 1945, 1950])
    expect(graduations(1600, 1900)).toEqual([1600, 1625, 1650, 1675, 1700, 1725, 1750, 1775, 1800, 1825, 1850, 1875, 1900])
  })
})

describe('disposition des vies', () => {
  it('borne chaque vie par sa naissance et son décès', () => {
    const l = disposer().lignes.find(x => x.id === 'grand')
    expect(l.debut).toBeCloseTo(1900, 2)
    expect(l.fin).toBeCloseTo(1970.46, 2)   // 15 juin
    expect(l.etat).toBe('decede')
  })

  it('prolonge une personne vivante jusqu’à aujourd’hui', () => {
    const l = disposer().lignes.find(x => x.id === 'moi')
    expect(l.etat).toBe('vivant')
    expect(l.fin).toBeCloseTo(2026, 1)
  })

  it('classe les vies de la plus ancienne à la plus récente', () => {
    expect(disposer().lignes.map(l => l.id)).toEqual(['grand', 'pere', 'moi'])
  })

  it('rattache à chaque vie ses événements datés', () => {
    const l = disposer().lignes.find(x => x.id === 'moi')
    expect(l.evenements.map(e => e.id)).toEqual(['n2', 'm1'])
    expect(l.evenements[1].annee).toBeCloseTo(1995.3, 1)
  })

  it('écarte les fiches sans date, sans les perdre', () => {
    const s = etat()
    s.people.push(personne('flou', 'Sans date'))
    const f = disposer(s)
    expect(f.lignes.map(l => l.id)).not.toContain('flou')
    expect(f.sansDate.map(p => p.id)).toEqual(['flou'])
  })

  it('ne présume pas vivant un aïeul né il y a deux siècles', () => {
    const s = {
      people: [personne('vieux', 'Aïeul lointain')],
      events: [
        { id: 'n', type: 'naissance', date: '1800-01-01', place: null, parts: [['vieux', 'enfant']], title: 'n' },
        { id: 'x', type: 'mariage', date: '1830-01-01', place: null, parts: [['vieux', 'époux']], title: 'm' }
      ]
    }
    const l = disposer(s).lignes[0]
    expect(l.etat).toBe('inconnu')
    // la barre s'arrête au dernier fait connu, pas à aujourd'hui
    expect(l.fin).toBeCloseTo(1830, 1)
  })

  it('tient la limite de présomption', () => {
    const s = {
      people: [personne('a', 'Presque')],
      events: [{ id: 'n', type: 'naissance', date: `${2026 - AGE_PRESUME_MAX + 1}-01-01`, place: null, parts: [['a', 'enfant']], title: 'n' }]
    }
    expect(disposer(s).lignes[0].etat).toBe('vivant')
  })

  it('englobe toutes les vies dans sa fenêtre', () => {
    const f = disposer()
    expect(f.debut).toBeLessThan(Math.min(...f.lignes.map(l => l.debut)))
    expect(f.fin).toBeGreaterThan(Math.max(...f.lignes.map(l => l.fin)))
  })

  it('ne plante pas sur un arbre vide', () => {
    const f = layoutFrise([], [], { now: le('2026-01-01') })
    expect(f.lignes).toEqual([])
    expect(f.debut).toBe(null)
  })

  it('n’inverse jamais une barre, même sur des dates incohérentes', () => {
    const s = {
      people: [personne('x', 'X')],
      events: [
        { id: 'n', type: 'naissance', date: '1990-01-01', place: null, parts: [['x', 'enfant']], title: 'n' },
        { id: 'd', type: 'décès', date: '1980-01-01', place: null, parts: [['x', 'défunt']], title: 'd' }
      ]
    }
    const l = disposer(s).lignes[0]
    expect(l.fin).toBeGreaterThanOrEqual(l.debut)
  })
})

describe('les dates affichées sont les vraies', () => {
  it('ne restitue pas une année arrondie — un décès en novembre reste dans son année', () => {
    const s = {
      people: [personne('e', 'Émile')],
      events: [
        { id: 'n', type: 'naissance', date: '1888-03-14', place: null, parts: [['e', 'enfant']], title: 'n' },
        { id: 'd', type: 'décès', date: '1957-11-02', place: null, parts: [['e', 'défunt']], title: 'd' }
      ]
    }
    const l = disposer(s).lignes[0]
    expect(l.dateDebut).toBe('1888-03-14')
    expect(l.dateFin).toBe('1957-11-02')
    // l'année décimale, elle, dépasse bien 1957.8 : c'est elle qui trompait
    expect(Math.round(l.fin)).toBe(1958)
  })

  it('conserve la date de chaque événement', () => {
    const l = disposer().lignes.find(x => x.id === 'moi')
    expect(l.evenements.map(e => e.date)).toEqual(['1970-01-01', '1995-05-05'])
  })
})
