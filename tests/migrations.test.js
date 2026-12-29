import { describe, it, expect } from 'vitest'
import { etapes, trajets, avancement, foyers, periode, chronique, aSituer, anneeDecimale, distanceKm, vitesse, EN_ROUTE } from '../src/migrations.js'

const L = (id, name, lat, lon) => ({ id, name, region: '', lat, lon })
const places = [
  L('oran', 'Oran', 35.7, -0.64), L('hbh', 'HAMMAM-BOU-HADJAR', 35.38, -0.97),
  L('bordeaux', 'Bordeaux', 44.84, -0.58), L('pessac', 'Pessac', 44.81, -0.63), L('lyon', 'Lyon', 45.75, 4.85),
  L('vegas', 'Las Vegas', 36.17, -115.14), { id: 'hameau', name: 'Hameau', region: '' }
]
const people = ['Jean', 'Rose', 'Paul', 'Lise', 'Marc'].map(n => ({ id: n.toLowerCase(), name: n + ' MARTIN' }))
const ev = (id, type, date, place, ...parts) => ({ id, type, date, place, title: id, parts })
const naissance = (id, date, place, enfant, ...parents) => ev(id, 'naissance', date, place, [enfant, 'enfant'], ...parents)
const etat = (...events) => ({ people, places, events })
const lieux = (s, id) => etapes(s, id).map(e => e.lieu.id)

describe('étapes d’une vie', () => {
  it('naître, avoir un enfant et mourir situent une personne', () => {
    const s = etat(
      ev('d', 'décès', '1990', 'lyon', ['jean', 'défunt']),
      naissance('n2', '1950', 'bordeaux', 'paul', ['jean', 'père'], ['rose', 'mère']),
      naissance('n1', '1920', 'oran', 'jean')
    )
    expect(lieux(s, 'jean')).toEqual(['oran', 'bordeaux', 'lyon'])
    expect(lieux(s, 'rose')).toEqual(['bordeaux'])
  })
  it('se marier à Las Vegas n’est pas une émigration', () => {
    const s = etat(naissance('n1', '1970', 'lyon', 'jean'), ev('m', 'mariage', '2000', 'vegas', ['jean', 'époux'], ['rose', 'épouse']))
    expect(lieux(s, 'jean')).toEqual(['lyon'])
    expect(lieux(s, 'rose')).toEqual([])
  })
  it('mais se marier dans le pays où l’on vivra ensuite prouve que l’on a traversé', () => {
    const pays = places.map(l => ({ ...l, pays: { oran: 'DZ', hbh: 'DZ', vegas: 'US' }[l.id] || 'FR' }))
    const mariage = (lieu) => ({ ...etat(naissance('n1', '1943', 'hbh', 'rose'), ev('m', 'mariage', '1963-09', lieu, ['jean', 'époux'], ['rose', 'épouse']), naissance('n2', '1980', 'lyon', 'paul', ['rose', 'mère'])), places: pays })
    expect(lieux(mariage('pessac'), 'rose')).toEqual(['hbh', 'pessac', 'lyon'])
    expect(lieux(mariage('vegas'), 'rose')).toEqual(['hbh', 'lyon'])
    expect(lieux(mariage('oran'), 'rose')).toEqual(['hbh', 'lyon'])
    // Sans changer de pays, un mariage ailleurs n'apprend rien.
    const lyonnais = { ...etat(naissance('n1', '1943', 'lyon', 'rose'), ev('m', 'mariage', '1963', 'pessac', ['jean', 'époux'], ['rose', 'épouse']), naissance('n2', '1980', 'lyon', 'paul', ['rose', 'mère'])), places: pays }
    expect(lieux(lyonnais, 'rose')).toEqual(['lyon'])
  })
  it('un départ clôt le séjour, sans déménager au port d’embarquement', () => {
    const s = etat(naissance('n1', '1920', 'hbh', 'jean'), ev('x', 'départ', '1962-08-08', 'oran', ['jean', 'sujet']), ev('d', 'décès', '2002', 'lyon', ['jean', 'défunt']))
    expect(lieux(s, 'jean')).toEqual(['hbh', 'lyon'])
    const [t] = trajets(s)
    expect(Math.floor(t.depuis)).toBe(1962)
    expect(avancement(t, 1962)).toBe(0)
    expect(avancement(t, 1963 + EN_ROUTE)).toBe(1)
  })
  it('être témoin quelque part ne veut pas dire y vivre', () => {
    const s = etat(naissance('n1', '1970', 'lyon', 'jean'), naissance('n2', '1999', 'oran', 'paul', ['jean', 'témoin']))
    expect(lieux(s, 'jean')).toEqual(['lyon'])
  })
  it('la maternité de la ville voisine n’est pas un déménagement', () => {
    const s = etat(naissance('n1', '1950', 'bordeaux', 'jean'), naissance('n2', '1980', 'pessac', 'paul', ['jean', 'père']))
    expect(etapes(s, 'jean')).toMatchObject([{ lieu: { id: 'bordeaux' }, depuis: 1950.5, jusque: 1980.5 }])
  })
  it('un enfant né après la mort de son père ne le déplace pas', () => {
    const s = etat(naissance('n1', '1910', 'oran', 'jean'), ev('d', 'décès', '1940-05', 'oran', ['jean', 'défunt']), naissance('n2', '1940-11', 'lyon', 'paul', ['jean', 'père'], ['rose', 'mère']))
    expect(lieux(s, 'jean')).toEqual(['oran'])
    expect(lieux(s, 'rose')).toEqual(['lyon'])
  })
  it('sans date ou sans position, un événement ne dit rien du trajet', () => {
    const s = etat(naissance('n1', '', 'oran', 'jean'), naissance('n2', '1950', 'hameau', 'paul', ['jean', 'père']), naissance('n3', '1955', null, 'lise', ['jean', 'père']))
    expect(etapes(s, 'jean')).toEqual([])
  })
})

describe('trajets', () => {
  const s = etat(naissance('n1', '1920', 'oran', 'jean'), naissance('n2', '1950', 'oran', 'paul', ['jean', 'père']), naissance('n3', '1970', 'lyon', 'lise', ['jean', 'père']))
  it('a eu lieu entre la dernière trace au départ et la première à l’arrivée', () => {
    expect(trajets(s)).toMatchObject([{ personne: 'jean', de: { id: 'oran' }, vers: { id: 'lyon' }, depuis: 1950.5, jusque: 1970.5, eventId: 'n3' }])
  })
  it('ne laisse pas quelqu’un traverser la mer pendant vingt ans', () => {
    const [t] = trajets(s)
    expect(avancement(t, 1960)).toBe(0)
    expect(avancement(t, 1970.5 - EN_ROUTE / 2)).toBeCloseTo(0.5)
    expect(avancement(t, 1970.5)).toBe(1)
  })
  it('ne part jamais avant d’avoir été vu au départ', () => {
    expect(avancement({ depuis: 1969.5, jusque: 1970.5 }, 1969)).toBe(0)
    expect(avancement({ depuis: 1969.5, jusque: 1970.5 }, 1970)).toBeCloseTo(0.5)
  })
})

describe('ce que montre la carte', () => {
  it('compte chaque lieu habité, du plus au moins fréquenté', () => {
    const s = etat(naissance('n1', '1920', 'oran', 'jean'), naissance('n2', '1950', 'lyon', 'paul', ['jean', 'père'], ['rose', 'mère']))
    expect(foyers(s).map(f => [f.lieu.id, f.depuis, f.passages.length])).toEqual([['lyon', 1950.5, 3], ['oran', 1920.5, 1]])
    expect(periode(s)).toEqual([1919, 1952])
    expect(periode(etat())).toBe(null)
  })
  it('raconte les arrivées avant la naissance qui les atteste, et regroupe les jumeaux', () => {
    const s = etat(
      naissance('n1', '1920', 'oran', 'jean'),
      naissance('j1', '1946-05-10', 'hbh', 'paul', ['jean', 'père'], ['rose', 'mère']),
      naissance('j2', '1946-05-10', 'hbh', 'lise', ['jean', 'père'], ['rose', 'mère']),
      ev('d', 'décès', '1980', 'lyon', ['jean', 'défunt'])
    )
    expect(chronique(s).map(r => r.texte)).toEqual([
      'Jean naît à Oran', 'Jean arrive à Hammam-Bou-Hadjar', 'Rose vit à Hammam-Bou-Hadjar',
      'Paul et Lise naissent à Hammam-Bou-Hadjar', 'Jean meurt à Lyon'
    ])
  })
  it('dit que le père est là avant de dire que l’enfant naît, quel que soit l’ordre des fiches', () => {
    const s = etat(naissance('n1', '1970', 'lyon', 'jean', ['marc', 'père']))
    expect(chronique(s).map(r => r.texte)).toEqual(['Marc vit à Lyon', 'Jean naît à Lyon'])
  })
  it('s’attarde sur un voyage, avance sinon, et file sur les siècles immobiles', () => {
    const recit = [{ an: 1700 }, { an: 1920 }, { an: 1950 }], voyages = [{ depuis: 1920, jusque: 1950 }]
    const [siecle, vide, voyage] = [1701, 1930, 1948].map(an => vitesse(recit, voyages, an))
    expect(siecle).toBeGreaterThan(vide)
    expect(vide).toBeGreaterThan(voyage)
  })
  it('ralentit aussi quand le départ est daté et l’arrivée lointaine', () => {
    expect(vitesse([], [{ depuis: 1962, jusque: 2002, parti: true }], 1963)).toBe(vitesse([], [{ depuis: 1950, jusque: 1964 }], 1963))
  })
  it('ne réclame que les lieux qui serviraient à la carte', () => {
    const s = etat(naissance('n1', '1950', 'hameau', 'jean'))
    expect(aSituer(s).map(l => l.id)).toEqual(['hameau'])
    expect(aSituer(etat(ev('m', 'mariage', '1950', 'hameau', ['jean', 'époux'], ['rose', 'épouse'])))).toEqual([])
    expect(aSituer(etat(naissance('n1', '', 'hameau', 'jean')))).toEqual([])
  })
})

describe('mesures', () => {
  it('place une date dans l’année, au milieu de ce qu’elle couvre', () => {
    expect(anneeDecimale('1970')).toBe(1970.5)
    expect(anneeDecimale('1970-01-01')).toBe(1970)
    expect(anneeDecimale('1970-07')).toBeGreaterThan(1970.5)
    expect(anneeDecimale('')).toBe(null)
  })
  it('mesure une distance en kilomètres', () => {
    expect(distanceKm(places[0], places[4])).toBeCloseTo(1200, -2)
  })
})
