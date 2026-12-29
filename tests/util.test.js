import { describe, it, expect } from 'vitest'
import { PLACES, eventLinks, lireDate, dateLongue, quand, de, life, age, hl } from '../src/util.js'

describe('dates — écrites comme on les dit', () => {
  it('comprend les façons courantes d’écrire une date', () => {
    for (const t of ['25/08/1922', '25-08-1922', '25.8.1922', '25 août 1922', '25 aout 1922', 'le 25 août 1922', '1922-08-25', '19220825']) {
      expect(lireDate(t), t).toBe('1922-08-25')
    }
    expect(lireDate('1er mai 1900')).toBe('1900-05-01')
    expect(lireDate('6 nov 2002')).toBe('2002-11-06')
  })

  it('accepte une date partielle — courant en généalogie', () => {
    expect(lireDate('1922')).toBe('1922')
    expect(lireDate('août 1922')).toBe('1922-08')
    expect(lireDate('08/1922')).toBe('1922-08')
    expect(lireDate('1922-08')).toBe('1922-08')
  })

  it('distingue l’absence de date d’une date incompréhensible', () => {
    expect(lireDate('  ')).toBe('')
    expect(lireDate('vers la Toussaint')).toBe(null)
    expect(lireDate('25 ju 1922')).toBe(null)       // juin ou juillet ?
    expect(lireDate('25 jui 1922')).toBe(null)
  })

  it('refuse une date qui n’existe pas', () => {
    expect(lireDate('31 février 1900')).toBe(null)
    expect(lireDate('29/02/1900')).toBe(null)       // 1900 n'est pas bissextile
    expect(lireDate('29/02/1904')).toBe('1904-02-29')
    expect(lireDate('12/13/1922')).toBe(null)
  })

  it('relit ce qu’elle a écrit', () => {
    for (const d of ['1922-08-25', '1900-05-01', '1970-07', '1916']) expect(lireDate(dateLongue(d))).toBe(d)
  })

  it('ne dit que ce que l’on sait', () => {
    expect(dateLongue('1916-11-04')).toBe('4 novembre 1916')
    expect(dateLongue('1970-07')).toBe('juillet 1970')
    expect(dateLongue('1916')).toBe('1916')
    expect(dateLongue(null)).toBe('')
    expect(quand('1916-11-04')).toBe('le 4 novembre 1916')
    expect(quand('1970-07')).toBe('en juillet 1970')
  })

  it('élide devant une voyelle', () => {
    expect(de('Inès')).toBe("d'Inès")
    expect(de('Élodie')).toBe("d'Élodie")
    expect(de('Carole')).toBe('de Carole')
  })
})

describe('eventLinks — un événement rejoint-il l’arbre ?', () => {
  it('accepte une naissance complète', () => {
    expect(eventLinks('naissance', ['enfant', 'père', 'mère'])).toBe(true)
    expect(eventLinks('naissance', ['enfant', 'mère'])).toBe(true)
  })

  it('refuse une naissance dont les participants n’ont pas de rôle exploitable', () => {
    // Le défaut d’origine : tous les rôles restaient à « sujet »
    expect(eventLinks('naissance', ['sujet', 'sujet', 'sujet'])).toBe(false)
    expect(eventLinks('naissance', ['enfant', 'témoin'])).toBe(false)
  })

  it('accepte une naissance sans parents connus — c’est une racine de l’arbre', () => {
    expect(eventLinks('naissance', ['enfant'])).toBe(true)
    expect(eventLinks('naissance', ['sujet'])).toBe(true)
  })

  it('exige deux époux pour un mariage', () => {
    expect(eventLinks('mariage', ['époux', 'épouse'])).toBe(true)
    expect(eventLinks('mariage', ['époux', 'témoin'])).toBe(false)
    expect(eventLinks('mariage', ['sujet'])).toBe(false)
  })

  it('ne juge pas les types qui ne structurent pas l’arbre', () => {
    expect(eventLinks('décès', ['défunt'])).toBe(true)
    expect(eventLinks('diplôme', ['sujet'])).toBe(true)
  })
})

describe('places offertes par chaque type', () => {
  // Des participants laissés à « sujet » ne relieraient personne.
  it('suffisent à relier les gens dans l’arbre', () => {
    for (const [type, roles] of Object.entries(PLACES)) expect(eventLinks(type, roles), type).toBe(true)
  })
})

describe('formatage', () => {
  it('affiche une période de vie, ouverte si la personne est vivante', () => {
    expect(life({ birth: '1992-04-17', death: null })).toBe('1992–')
    expect(life({ birth: '1888-03-14', death: '1957-11-02' })).toBe('1888–1957')
    expect(life({ birth: null, death: null })).toBe('—')
  })

  it('calcule l’âge au décès', () => {
    expect(age({ birth: '1888-03-14', death: '1957-11-02' })).toBe('69 ans')
  })

  it('ne prétend pas connaître un âge sans date de naissance', () => {
    expect(age({ birth: null, death: null })).toBe('—')
  })
})

describe('âge — l’anniversaire de l’année en cours', () => {
  it('ne donne pas 187 ans à qui n’a pas de décès connu', () => {
    expect(age({ birth: '1839-04-13', death: null }, le('2026-12-28'))).toBe('—')
    expect(age({ birth: '1920-04-13', death: null }, le('2026-12-28'))).toBe('106 ans')
  })
  const le = (s) => new Date(s + 'T12:00:00')

  it('ne compte pas l’année en cours tant que l’anniversaire n’est pas passé', () => {
    // Né le 11 décembre 1999, au 10 août 2026 : 26 ans, pas 27
    expect(age({ birth: '1999-12-11', death: null }, le('2026-08-10'))).toBe('26 ans')
  })

  it('compte l’année dès le jour de l’anniversaire', () => {
    expect(age({ birth: '1999-12-11', death: null }, le('2026-12-11'))).toBe('27 ans')
    expect(age({ birth: '1999-12-11', death: null }, le('2026-12-12'))).toBe('27 ans')
  })

  it('ne la compte pas la veille', () => {
    expect(age({ birth: '1999-12-11', death: null }, le('2026-12-10'))).toBe('26 ans')
  })

  it('applique la même règle à l’âge au décès', () => {
    // Mort en janvier, avant son anniversaire de mars
    expect(age({ birth: '1888-03-14', death: '1957-01-02' })).toBe('68 ans')
    expect(age({ birth: '1888-03-14', death: '1957-03-14' })).toBe('69 ans')
  })

  it('signale une approximation quand la date est partielle', () => {
    expect(age({ birth: '1999', death: null }, le('2026-08-10'))).toBe('≈ 27 ans')
    expect(age({ birth: '1830', death: '1900' })).toBe('≈ 70 ans')
  })

  it('gère un mois connu sans le jour', () => {
    expect(age({ birth: '1999-12', death: null }, le('2026-08-10'))).toBe('26 ans')
    expect(age({ birth: '1999-08', death: null }, le('2026-08-10'))).toBe('27 ans')
  })

  it('ne renvoie pas d’âge négatif sur une date incohérente', () => {
    expect(age({ birth: '2030-01-01', death: null }, le('2026-08-10'))).toBe('—')
  })

  it('met en surbrillance la portion recherchée', () => {
    expect(hl('Suzanne Delcourt', 'zan')).toEqual({ a: 'Su', b: 'zan', c: 'ne Delcourt' })
    expect(hl('Suzanne', '')).toEqual({ a: 'Suzanne', b: '', c: '' })
    expect(hl('Suzanne', 'xyz')).toEqual({ a: 'Suzanne', b: '', c: '' })
  })
})
