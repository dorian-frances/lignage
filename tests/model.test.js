import { describe, it, expect } from 'vitest'
import {
  parentsOf, childrenOf, spousesOf, partnersOf, siblingsOf, eventsOf,
  vitalsIndex, datedPerson, upsertEvent, detachPerson, completude, CRITERES_DOSSIER
} from '../src/model.js'

const personne = (id, name, extra = {}) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null, ...extra })

// Le cas rapporté : une naissance saisie à la main, sans mariage entre les parents.
const etat = () => ({
  people: [personne('moi', 'Dorian'), personne('pere', 'Jean'), personne('mere', 'Marie'), personne('soeur', 'Léa')],
  places: [{ id: 'lyon', name: 'Lyon', region: 'Rhône' }],
  events: [
    { id: 'n1', type: 'naissance', date: '1992-04-17', place: 'lyon', parts: [['moi', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Dorian' },
    { id: 'n2', type: 'naissance', date: '1995-02-01', place: 'lyon', parts: [['soeur', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'naissance de Léa' }
  ]
})

describe('relations déduites des événements', () => {
  it('relie l’enfant à ses deux parents sans qu’un mariage soit saisi', () => {
    expect(parentsOf(etat(), 'moi').sort()).toEqual(['mere', 'pere'])
  })

  it('relie les parents à leurs enfants', () => {
    expect(childrenOf(etat(), 'pere').sort()).toEqual(['moi', 'soeur'])
  })

  it('déduit la fratrie des parents communs', () => {
    expect(siblingsOf(etat(), 'moi')).toEqual(['soeur'])
  })

  it('ne déclare pas conjoints deux parents non mariés', () => {
    expect(spousesOf(etat(), 'pere')).toEqual([])
  })

  it('les traite pourtant comme partenaires, pour les placer côte à côte', () => {
    expect(partnersOf(etat(), 'pere')).toEqual(['mere'])
    expect(partnersOf(etat(), 'mere')).toEqual(['pere'])
  })

  it('reconnaît les conjoints dès qu’un mariage existe', () => {
    const s = etat()
    s.events.push({ id: 'm1', type: 'mariage', date: '1990-06-01', place: 'lyon', parts: [['pere', 'époux'], ['mere', 'épouse']], title: 'mariage' })
    expect(spousesOf(s, 'pere')).toEqual(['mere'])
    // le partenariat ne doit pas être compté deux fois
    expect(partnersOf(s, 'pere')).toEqual(['mere'])
  })

  it('ne relie personne quand les rôles sont restés à « sujet »', () => {
    const s = etat()
    s.events = [{ id: 'x', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'sujet'], ['pere', 'sujet'], ['mere', 'sujet']], title: 'n' }]
    expect(parentsOf(s, 'moi')).toEqual([])
  })

  it('classe la chronologie d’une personne par date', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '2050-01-01', place: null, parts: [['moi', 'défunt']], title: 'décès' })
    expect(eventsOf(s, 'moi').map(e => e.id)).toEqual(['n1', 'd1'])
  })
})

describe('dates déduites de l’événement, pas de la fiche', () => {
  it('renseigne naissance et lieu depuis l’événement seul', () => {
    const s = etat()
    const v = vitalsIndex(s.events)
    const p = datedPerson(s.people[0], v)
    expect(p.birth).toBe('1992-04-17')
    expect(p.bp).toBe('lyon')
  })

  it('renseigne le décès et son lieu', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '2050-03-02', place: 'lyon', parts: [['moi', 'défunt']], title: 'décès' })
    const p = datedPerson(s.people[0], vitalsIndex(s.events))
    expect(p.death).toBe('2050-03-02')
    expect(p.dp).toBe('lyon')
  })

  it('accepte une naissance dont le sujet n’a pas le rôle « enfant »', () => {
    const s = etat()
    s.events = [{ id: 'x', type: 'naissance', date: '1830-01-01', place: null, parts: [['moi', 'sujet']], title: 'n' }]
    expect(datedPerson(s.people[0], vitalsIndex(s.events)).birth).toBe('1830-01-01')
  })

  it('conserve la valeur stockée quand aucun événement ne la porte', () => {
    const importe = personne('vieux', 'Aïeul', { birth: '1750-01-01' })
    expect(datedPerson(importe, vitalsIndex([])).birth).toBe('1750-01-01')
  })

  it('ne fabrique pas de date quand il n’y en a nulle part', () => {
    expect(datedPerson(personne('x', 'X'), {}).birth).toBe(null)
  })
})

describe('enregistrement d’un événement', () => {
  it('ajoute un événement inédit', () => {
    const events = upsertEvent([], { id: 'a', type: 'naissance', parts: [] })
    expect(events).toHaveLength(1)
  })

  it('met à jour en place plutôt que de créer un doublon', () => {
    const avant = [{ id: 'a', type: 'naissance', parts: [['moi', 'sujet']], title: 'ancien' }]
    const apres = upsertEvent(avant, { id: 'a', type: 'naissance', parts: [['moi', 'enfant']], title: 'corrigé' })
    expect(apres).toHaveLength(1)
    expect(apres[0].title).toBe('corrigé')
    expect(apres[0].parts[0][1]).toBe('enfant')
  })

  it('laisse les autres événements intacts', () => {
    const avant = [{ id: 'a', parts: [] }, { id: 'b', parts: [], title: 'b' }]
    const apres = upsertEvent(avant, { id: 'a', parts: [], title: 'a2' })
    expect(apres.find(e => e.id === 'b').title).toBe('b')
  })
})

describe('suppression d’une personne', () => {
  it('la détache de ses événements sans toucher aux autres participants', () => {
    const { people, events } = detachPerson(etat(), 'pere')
    expect(people.map(p => p.id)).not.toContain('pere')
    const n1 = events.find(e => e.id === 'n1')
    expect(n1.parts.map(p => p[0])).toEqual(['moi', 'mere'])
  })

  it('retire les événements devenus vides', () => {
    const s = etat()
    s.events = [{ id: 'seul', type: 'décès', date: '2000-01-01', place: null, parts: [['moi', 'défunt']], title: 'd' }]
    expect(detachPerson(s, 'moi').events).toEqual([])
  })
})

describe('complétude du dossier', () => {
  // Le dossier de « moi » : naissance datée et située, parents connus, mais ni
  // décès, ni profession, et un seul événement.
  const dossier = (id = 'moi', s = etat()) =>
    completude(s, s.people.find(p => p.id === id), vitalsIndex(s.events))

  it('nomme ce qui manque, pas seulement un chiffre', () => {
    expect(dossier().manquants).toEqual(['décès', 'profession', 'plus de trois événements'])
  })

  it('compte les critères tenus, en s’appuyant sur les dates déduites', () => {
    // naissance, lieu et parents sur six critères
    expect(dossier().pct).toBe(50)
  })

  it('ne compte jamais le mariage : un couple peut divorcer', () => {
    const s = etat()
    s.events.push({ id: 'm1', type: 'mariage', date: '1990-06-01', place: 'lyon', parts: [['pere', 'époux'], ['mere', 'épouse']], title: 'mariage' })
    const avant = completude(etat(), etat().people.find(p => p.id === 'pere'), vitalsIndex(etat().events))
    const apres = dossier('pere', s)
    // le mariage n'ajoute qu'un événement à la chronologie — jamais un critère
    expect(apres.manquants).toEqual(avant.manquants)
    expect(CRITERES_DOSSIER.map(c => c.cle)).not.toContain('mariage')
  })

  it('atteint 100 % quand tout est renseigné', () => {
    const s = etat()
    s.people = s.people.map(p => p.id === 'moi' ? { ...p, job: 'libraire' } : p)
    s.events.push(
      { id: 'd1', type: 'décès', date: '2080-01-01', place: 'lyon', parts: [['moi', 'défunt']], title: 'décès' },
      { id: 'm1', type: 'mariage', date: '2020-01-01', place: 'lyon', parts: [['moi', 'époux'], ['soeur', 'épouse']], title: 'm' },
      { id: 'x1', type: 'mariage', date: '2021-01-01', place: 'lyon', parts: [['moi', 'témoin']], title: 'x' }
    )
    const d = dossier('moi', s)
    expect(d.manquants).toEqual([])
    expect(d.pct).toBe(100)
  })

  it('renvoie zéro pour une fiche vide de tout', () => {
    const s = { people: [personne('seul', 'Seul')], places: [], events: [] }
    expect(dossier('seul', s).pct).toBe(0)
  })
})

describe('renommer une personne ne casse aucun lien', () => {
  it('conserve les relations, qui reposent sur les identifiants', () => {
    const s = etat()
    // un renommage n'est qu'une écriture sur la fiche : les événements ne bougent pas
    s.people = s.people.map(p => p.id === 'pere' ? { ...p, name: 'Jean-Pierre' } : p)
    expect(childrenOf(s, 'pere').sort()).toEqual(['moi', 'soeur'])
    expect(parentsOf(s, 'moi').sort()).toEqual(['mere', 'pere'])
  })
})
