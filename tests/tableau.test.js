import { describe, it, expect } from 'vitest'
import { voisin } from '../src/navigation.js'
import { zoomerVers, cadrer, montrer, Z_MIN, Z_MAX } from '../src/camera.js'
import { actionDe, RACCOURCIS, GROUPES } from '../src/raccourcis.js'

describe('déplacement au clavier', () => {
  const s = {
    people: ['pere', 'mere', 'aine', 'cadet', 'voisine'].map(id => ({ id, name: id })),
    events: ['aine', 'cadet'].map(id => ({ id: 'n' + id, type: 'naissance', date: null, parts: [[id, 'enfant'], ['pere', 'père'], ['mere', 'mère']] }))
  }
  const pos = { pere: { x: 100, y: 0 }, mere: { x: 300, y: 0 }, aine: { x: 90, y: 200 }, cadet: { x: 310, y: 200 }, voisine: { x: 600, y: 200 } }

  it('monte vers le parent le plus proche, descend vers l’enfant le plus proche', () => {
    expect(voisin(s, pos, 'cadet', 'haut')).toBe('mere')
    expect(voisin(s, pos, 'pere', 'bas')).toBe('aine')
  })
  it('revient d’où l’on vient', () => {
    expect(voisin(s, pos, 'pere', 'bas', 'cadet')).toBe('cadet')
    expect(voisin(s, pos, 'pere', 'bas', 'voisine')).toBe('aine')
  })
  it('suit la rangée à gauche et à droite, sans en sortir', () => {
    expect(voisin(s, pos, 'aine', 'droite')).toBe('cadet')
    expect(voisin(s, pos, 'voisine', 'droite')).toBe(null)
    expect(voisin(s, pos, 'aine', 'gauche')).toBe(null)
  })
  it('ne va nulle part quand la filiation s’arrête', () => {
    expect(voisin(s, pos, 'pere', 'haut')).toBe(null)
  })
})

describe('caméra', () => {
  const zone = { x: 0, y: 60, w: 1000, h: 600 }
  it('laisse immobile le point visé — c’est ce qui fait un zoom', () => {
    const cam = { x: 40, y: -30, z: 0.8 }
    const c = zoomerVers(cam, 1.5, 500, 300)
    expect((500 - c.x) / c.z).toBeCloseTo((500 - cam.x) / cam.z)
    expect((300 - c.y) / c.z).toBeCloseTo((300 - cam.y) / cam.z)
  })
  it('borne le zoom des deux côtés', () => {
    expect(zoomerVers({ x: 0, y: 0, z: 1 }, 100, 0, 0).z).toBe(Z_MAX)
    expect(zoomerVers({ x: 0, y: 0, z: 1 }, 0.001, 0, 0).z).toBe(Z_MIN)
  })
  it('cadre tout l’arbre dans la zone libre, sans grossir trois cartes', () => {
    const c = cadrer({ x: 100, y: 0, w: 4000, h: 900 }, zone)
    expect(100 * c.z + c.x).toBeGreaterThanOrEqual(0)
    expect(4100 * c.z + c.x).toBeLessThanOrEqual(1000)
    expect(cadrer({ x: 0, y: 0, w: 172, h: 78 }, zone).z).toBe(1)
  })
  it('ne bouge pas quand la carte est déjà visible', () => {
    const cam = { x: 0, y: 0, z: 1 }
    expect(montrer(cam, { x: 300, y: 200, w: 172, h: 78 }, zone)).toBe(cam)
  })
  it('ramène à l’écran une carte qui en sort, d’un côté comme de l’autre', () => {
    const cam = { x: 0, y: 0, z: 1 }
    expect(montrer(cam, { x: 1200, y: 200, w: 172, h: 78 }, zone).x + 1372).toBe(976)
    expect(montrer(cam, { x: -300, y: 200, w: 172, h: 78 }, zone).x - 300).toBe(24)
  })
})

describe('raccourcis', () => {
  const touche = (key, extra = {}) => actionDe({ key, code: '', ...extra })
  it('n’attribue jamais deux actions à une même touche', () => {
    const vues = Object.values(RACCOURCIS).flatMap(r => [...(r.touches || []), ...(r.codes || [])].map(t => [t, !!r.meta, !!r.maj].join()))
    expect(new Set(vues).size).toBe(vues.length)
  })
  it('les documente tous dans l’aide', () => {
    expect(GROUPES.flatMap(g => g.cles).sort()).toEqual(Object.keys(RACCOURCIS).sort())
  })
  it('lit les chiffres sur un clavier AZERTY, où « 1 » donne « & »', () => {
    expect(actionDe({ key: '&', code: 'Digit1' })).toBe('tout')
    expect(actionDe({ key: 'é', code: 'Digit2' })).toBe('selection')
  })
  it('laisse au navigateur ses propres raccourcis', () => {
    expect(touche('n', { metaKey: true })).toBe(null)
    expect(touche('p', { metaKey: true })).toBe(null)
    expect(touche('f', { ctrlKey: true })).toBe(null)
  })
  it('distingue annuler de rétablir', () => {
    expect(touche('z', { metaKey: true })).toBe('annuler')
    expect(touche('Z', { metaKey: true, shiftKey: true })).toBe('retablir')
    expect(touche('k', { metaKey: true })).toBe('chercher')
  })
  it('ignore une frappe sans touche — le remplissage automatique en émet', () => {
    expect(actionDe({})).toBe(null)
  })
})
