import { describe, it, expect } from 'vitest'
import { decouperNom, nomDeNaissance, familles, parActualite } from '../src/familles.js'

const p = (id, name) => ({ id, name })
const n = (enfant, pere, mere) => ({ id: 'n' + enfant, type: 'naissance', date: null, parts: [[enfant, 'enfant'], ...(pere ? [[pere, 'père']] : []), ...(mere ? [[mere, 'mère']] : [])] })

describe('découpage du nom', () => {
  it('se fie aux capitales quand le nom en porte', () => {
    expect(decouperNom('Dominique SCHIANO DI FERRUZZO')).toEqual({ prenoms: 'Dominique', nom: 'SCHIANO DI FERRUZZO' })
    expect(decouperNom('Alain Yves Pierre BELZE')).toEqual({ prenoms: 'Alain Yves Pierre', nom: 'BELZE' })
    expect(decouperNom('Laura ?/COURTET')).toEqual({ prenoms: 'Laura', nom: '?/COURTET' })
    expect(decouperNom('Catalina de BAS')).toEqual({ prenoms: 'Catalina', nom: 'de BAS' })
  })

  it('prend sinon le dernier mot, avec ses particules', () => {
    expect(decouperNom('Jean-Charles Cangioloni')).toEqual({ prenoms: 'Jean-Charles', nom: 'Cangioloni' })
    expect(decouperNom('Pierre de la Tour')).toEqual({ prenoms: 'Pierre', nom: 'de la Tour' })
    expect(decouperNom('Émile')).toEqual({ prenoms: 'Émile', nom: '' })
  })
})

describe('nom de naissance', () => {
  const etat = {
    people: [p('sylvain', 'Sylvain FRANCES'), p('gislhaine', 'Gislhaine LALANNE/FRANCES'), p('floriane', 'Floriane THIEBAUGEORGES/FRANCES'),
      p('guillaume', 'Guillaume Hoizey'), p('carole', 'Carole Cangioloni'), p('marie', 'Marie Hoizey-Cangioloni'), p('sara', 'Sara BOCCON-GIBOD'), p('laura', 'Laura ?/COURTET')],
    events: [n('floriane', 'sylvain', 'gislhaine'), n('marie', 'guillaume', 'carole')]
  }
  it('tranche entre deux noms par la filiation, le père d’abord', () => {
    expect(nomDeNaissance(etat, 'floriane')).toBe('FRANCES')
    expect(nomDeNaissance(etat, 'marie')).toBe('Hoizey')
  })
  it('retient le premier nom écrit quand les parents sont inconnus', () => {
    expect(nomDeNaissance(etat, 'gislhaine')).toBe('LALANNE')
    expect(nomDeNaissance(etat, 'sara')).toBe('BOCCON-GIBOD')
  })
  it('n’attribue pas le nom du mari quand celui de naissance est inconnu', () => {
    expect(nomDeNaissance(etat, 'laura')).toBe(null)
  })
  it('ne boucle pas sur une filiation circulaire', () => {
    const s = { people: [p('a', 'A X/Y'), p('b', 'B X/Y')], events: [n('a', 'b'), n('b', 'a')] }
    expect(() => nomDeNaissance(s, 'a')).not.toThrow()
  })
})

describe('couleurs des familles', () => {
  const people = [p('1', 'Ana FRANCES'), p('2', 'Luc Frances'), p('3', 'Zoé THIÉBAUGEORGES'), p('4', 'Max THIEBAUGEORGES'), p('5', 'Eva SEULE')]
  it('réunit un même nom quelles que soient capitales et accents', () => {
    expect(familles({ people, events: [] }).liste.map(f => f.membres.length)).toEqual([2, 2])
  })
  it('laisse neutre un nom porté par une seule personne', () => {
    expect(familles({ people, events: [] }).couleurDe['5']).toBeUndefined()
  })
  it('ne repeint pas une famille quand une autre disparaît', () => {
    const tous = [...people, p('0a', 'Ida HOIZEY'), p('0b', 'Guy HOIZEY')]
    const avant = familles({ people: [tous[5], tous[6], ...people], events: [] })
    const apres = familles({ people: [tous[6], ...people], events: [] })
    expect(apres.couleurDe['1']).toBe(avant.couleurDe['1'])
    expect(apres.couleurDe['3']).toBe(avant.couleurDe['3'])
  })
  it('donne des couleurs distinctes tant qu’il en reste', () => {
    const huit = 'ABCDEFGH'.split('').flatMap(l => [p(l + 1, 'X ' + l.repeat(5)), p(l + 2, 'Y ' + l.repeat(5))])
    expect(new Set(familles({ people: huit, events: [] }).liste.map(f => f.couleur)).size).toBe(8)
  })
})

describe('noms espagnols doubles', () => {
  const etat = {
    people: [p('juan', 'Juan PINA SAN JUAN'), p('pedro', 'Pedro PINA'), p('jose', 'José MANZANO ALICENT'), p('joseph', 'Joseph MANZANO PALOMARES'), p('diego', 'Diego MANZANO'), p('seul', 'Ana PINARES LOPEZ')],
    events: [n('juan', 'pedro'), n('jose', 'joseph'), n('joseph', 'diego'), n('seul', 'pedro')]
  }
  it('portent d’abord le nom du père, de génération en génération', () => {
    expect(nomDeNaissance(etat, 'juan')).toBe('PINA')
    expect(nomDeNaissance(etat, 'jose')).toBe('MANZANO')
  })
  it('mais un nom qui commence par les mêmes lettres en est un autre', () => {
    expect(nomDeNaissance(etat, 'seul')).toBe('PINARES LOPEZ')
  })
})

it('la légende commence par les familles d’aujourd’hui, pas par les plus nombreuses', () => {
  const vitals = { a: { birth: '1700' }, b: { birth: '1710' }, c: { birth: '1720' }, d: { birth: '1960' }, e: { birth: '1999' }, f: {} }
  const liste = [{ nom: 'MARTINEZ', membres: ['a', 'b', 'c'] }, { nom: 'SANS', membres: ['f'] }, { nom: 'FRANCES', membres: ['d', 'e'] }]
  expect(parActualite(liste, vitals).map(f => f.nom)).toEqual(['FRANCES', 'MARTINEZ', 'SANS'])
})
