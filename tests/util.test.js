import { describe, it, expect } from 'vitest'
import { maskDate, eventLinks, missingRolesHint, linkingRoles, defaultRole, life, age, fmt, hl, wrapLabel } from '../src/util.js'

describe('maskDate — les tirets se placent seuls', () => {
  it('insère les tirets au fil de la frappe', () => {
    expect(maskDate('1')).toBe('1')
    expect(maskDate('1992')).toBe('1992')
    expect(maskDate('19920')).toBe('1992-0')
    expect(maskDate('199204')).toBe('1992-04')
    expect(maskDate('1992041')).toBe('1992-04-1')
    expect(maskDate('19920417')).toBe('1992-04-17')
  })

  it('reste stable quand la valeur déjà masquée repasse dans le masque', () => {
    expect(maskDate('1992-04-17')).toBe('1992-04-17')
  })

  it("laisse l'effacement arrière retirer le tiret sans blocage", () => {
    // « 1992-0 » moins un caractère : le tiret final doit disparaître de lui-même
    expect(maskDate('1992-')).toBe('1992')
    expect(maskDate('1992-04-')).toBe('1992-04')
  })

  it('ignore ce qui n’est pas un chiffre et plafonne à huit chiffres', () => {
    expect(maskDate('19a9b2')).toBe('1992')
    expect(maskDate('1992041789')).toBe('1992-04-17')
  })

  it('accepte une date partielle — courant en généalogie', () => {
    expect(maskDate('1830')).toBe('1830')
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

  it('donne une consigne de correction pour les types structurants', () => {
    expect(missingRolesHint('naissance')).toContain('enfant')
    expect(missingRolesHint('mariage')).toContain('époux')
  })
})

describe('rôles attribués par défaut selon le type', () => {
  it('ordonne une naissance en enfant, père, mère', () => {
    expect(defaultRole('naissance', 0)).toBe('enfant')
    expect(defaultRole('naissance', 1)).toBe('père')
    expect(defaultRole('naissance', 2)).toBe('mère')
  })

  it('ordonne un mariage en époux, épouse', () => {
    expect(defaultRole('mariage', 0)).toBe('époux')
    expect(defaultRole('mariage', 1)).toBe('épouse')
  })

  it('bascule sur témoin au-delà des rôles structurants', () => {
    expect(defaultRole('naissance', 3)).toBe('témoin')
    expect(defaultRole('mariage', 2)).toBe('témoin')
  })

  it('n’invente aucun rôle pour un type inconnu', () => {
    expect(linkingRoles('anniversaire')).toEqual([])
    expect(defaultRole('anniversaire', 0)).toBe('témoin')
  })
})

describe('formatage', () => {
  it('affiche une période de vie, ouverte si la personne est vivante', () => {
    expect(life({ birth: '1992-04-17', death: null })).toBe('1992–')
    expect(life({ birth: '1888-03-14', death: '1957-11-02' })).toBe('1888–1957')
    expect(life({ birth: null, death: null })).toBe('—')
  })

  it('calcule l’âge au décès', () => {
    expect(age({ birth: '1888-03-14', death: '1957-11-02' })).toBe('69 ans (au décès)')
  })

  it('ne prétend pas connaître un âge sans date de naissance', () => {
    expect(age({ birth: null, death: null })).toBe('—')
  })
})

describe('âge — l’anniversaire de l’année en cours', () => {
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
    expect(age({ birth: '1888-03-14', death: '1957-01-02' })).toBe('68 ans (au décès)')
    expect(age({ birth: '1888-03-14', death: '1957-03-14' })).toBe('69 ans (au décès)')
  })

  it('signale une approximation quand la date est partielle', () => {
    expect(age({ birth: '1999', death: null }, le('2026-08-10'))).toBe('≈ 27 ans')
    expect(age({ birth: '1830', death: '1900' })).toBe('≈ 70 ans (au décès)')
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

  it('formate une date absente sans planter', () => {
    expect(fmt(null)).toBe('—')
    expect(fmt('1992-04-17')).toBe('1992.04.17')
  })
})

describe('wrapLabel — un nom passe à la ligne, jamais à la trappe', () => {
  it('laisse un nom court sur une seule ligne', () => {
    expect(wrapLabel('Paul Vasseur', 16)).toEqual(['Paul Vasseur'])
  })

  it('replie un nom long aux espaces', () => {
    expect(wrapLabel('Marie-Antoinette Delcourt', 16)).toEqual(['Marie-Antoinette', 'Delcourt'])
  })

  it('n’ampute jamais un mot plus long que la limite', () => {
    const l = wrapLabel('Bartholomeusz Vandenberghe', 10)
    expect(l).toEqual(['Bartholomeusz', 'Vandenberghe'])
    expect(l.join(' ')).toBe('Bartholomeusz Vandenberghe')
  })

  it('remplit chaque ligne avant d’en ouvrir une autre', () => {
    expect(wrapLabel('Jean Luc De La Tour', 12)).toEqual(['Jean Luc De', 'La Tour'])
  })

  it('conserve tous les mots, quel que soit le découpage', () => {
    const nom = 'Anne Marie Josephe Chauvin Roussel'
    expect(wrapLabel(nom, 14).join(' ')).toBe(nom)
  })

  it('ne rend aucune ligne pour un nom vide', () => {
    expect(wrapLabel('', 16)).toEqual([])
    expect(wrapLabel(null, 16)).toEqual([])
  })
})
