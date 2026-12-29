import { describe, it, expect } from 'vitest'
import { projeter, situer, arc, debutArc, rangs, regrouper, placerEtiquettes, BORNES } from '../src/carte.js'
import { zoomerVers, cadrer } from '../src/camera.js'
import { cleLieu, repertoire, chercherLieu } from '../serveur/lieux.js'
import { paysFrequents } from '../src/migrations.js'
import { nomLieu } from '../src/util.js'

const paris = { id: 'paris', lat: 48.85, lon: 2.35 }, sevres = { id: 'sevres', lat: 48.82, lon: 2.22 }, oran = { id: 'oran', lat: 35.7, lon: -0.64 }

describe('géométrie de la carte', () => {
  it('le nord est en haut, l’est à droite, et l’on retrouve un lieu d’où l’on clique', () => {
    const p = projeter(paris), o = projeter(oran)
    expect(p.y).toBeLessThan(o.y)
    expect(p.x).toBeGreaterThan(o.x)
    expect(situer(p.x, p.y)).toEqual({ lat: 48.85, lon: 2.35 })
  })
  it('l’aller et le retour ne se recouvrent pas', () => {
    const a = { x: 0, y: 0 }, b = { x: 100, y: 0 }
    expect(Math.sign(arc(a, b).c.y)).toBe(-Math.sign(arc(b, a).c.y))
  })
  it('un arc qui s’allonge part du même point et finit à destination', () => {
    const v = arc({ x: 0, y: 0 }, { x: 100, y: 40 })
    expect(debutArc(v, 1)).toEqual(v)
    expect(debutArc(v, 0).b).toEqual(v.a)
  })
  it('écarte ceux qui font le même voyage', () => {
    expect(rangs([['a', 'b'], ['a', 'b'], ['b', 'a'], ['a', 'b']])).toEqual([0, 1, 0, 2])
  })
  it('réunit de loin les communes voisines, les sépare de près', () => {
    const fs = [{ lieu: paris }, { lieu: sevres }, { lieu: oran }]
    expect(regrouper(fs, 18 / 2).map(g => g.foyers.length)).toEqual([2, 1])
    expect(regrouper(fs, 18 / 40)).toHaveLength(3)
  })
  it('zoome dans ses propres bornes, pas dans celles du tableau', () => {
    expect(zoomerVers({ x: 0, y: 0, z: 10 }, 2, 0, 0, BORNES).z).toBe(20)
    expect(cadrer({ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 900, h: 900 }, { max: 24, bornes: BORNES }).z).toBe(24)
  })
})

describe('étiquettes', () => {
  const chevauche = (a, b) => Math.abs(a.y - b.y) < 18 && a.ancre === b.ancre && Math.abs(a.x - b.x) < 40
  it('passe de l’autre côté quand la place est prise', () => {
    const es = placerEtiquettes([{ id: 'a', x: 0, y: 0, r: 5, texte: 'Marseille' }, { id: 'b', x: 14, y: 0, r: 5, texte: 'Aubagne' }])
    expect(es.map(e => e.ancre)).toEqual(['end', 'start'])
  })
  it('omet celle qui ne tient nulle part plutôt que de l’écrire par-dessus', () => {
    const es = placerEtiquettes(Array.from({ length: 9 }, (_, i) => ({ id: i, x: i % 3, y: i / 3, r: 3, texte: 'Villeneuve' })))
    expect(es.length).toBeLessThan(9)
    expect(es.some((a, i) => es.some((b, j) => i !== j && chevauche(a, b)))).toBe(false)
  })
})

describe('répertoire de villes', () => {
  it('trouve un lieu malgré la casse, les accents, les tirets et l’arrondissement', () => {
    expect(cleLieu('ST-CLOUD')).toBe(cleLieu('Saint-Cloud'))
    expect(cleLieu('Paris 11ᵉ')).toBe('paris')
    expect(cleLieu('HAMMAM-BOU-HADJAR')).toBe(cleLieu('Hammam Bou Hadjar'))
    expect(cleLieu('Épinal')).toBe('epinal')
  })
  const ville = (name, country, population) => ({ name, country, population, loc: { coordinates: [2, 48] } })
  it('préfère l’homonyme du pays le plus cité dans l’arbre, puis le plus peuplé', () => {
    const chercher = repertoire([ville('Saint-Cloud', 'FR', 30000), ville('Saint Cloud', 'US', 66000)])
    expect(chercher('Saint-Cloud', ['FR'])[0].region).toBe('France')
    expect(paysFrequents([{ pays: 'US' }, { pays: 'FR' }, {}, { pays: 'FR' }])).toEqual(['FR', 'US'])
    expect(chercher('Saint-Cloud', ['FR', 'US'])[0].region).toBe('France')
    expect(chercher('Saint-Cloud')[0].region).toBe('États-Unis')
    expect(chercher('Nulle-Part')).toEqual([])
  })
  it('connaît les communes de l’arbre, Algérie comprise', () => {
    expect(chercherLieu('HAMMAM-BOU-HADJAR')[0]).toMatchObject({ pays: 'DZ', region: 'Algérie' })
  })
})

it('un nom tout en capitales se lit normalement', () => {
  expect(nomLieu({ name: 'HAMMAM-BOU-HADJAR' })).toBe('Hammam-Bou-Hadjar')
  expect(nomLieu({ name: 'L’ÉTANG DU ROI' })).toBe('L’Étang Du Roi')
  expect(nomLieu({ name: 'Le Plessis-Robinson' })).toBe('Le Plessis-Robinson')
})

it('l’app et le fond de carte partagent la même projection', async () => {
  const { geoMercator } = await import('d3-geo')
  const [x, y] = geoMercator().scale(1000).translate([0, 0])([2.35, 48.85])
  expect(projeter(paris).x).toBeCloseTo(x, 6)
  expect(projeter(paris).y).toBeCloseTo(y, 6)
})
