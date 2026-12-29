import { describe, it, expect } from 'vitest'
import {
  parentsOf, childrenOf, spousesOf, partnersOf, siblingsOf, eventsOf,
  vitalsIndex, datedPerson, upsertEvent, detachPerson, completude, CRITERES_DOSSIER, anomalies,
  trierPersonnes, sexeDe, aChercher, doutes, doutesDe
} from '../src/model.js'
import { brouillonDepuis, appliquer } from '../src/brouillon.js'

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

describe('contrôles de cohérence', () => {
  const eventLinks = (type, roles) => {
    if (type === 'naissance') return roles.length < 2 || (roles.includes('enfant') && (roles.includes('père') || roles.includes('mère')))
    return true
  }
  const codes = (s) => anomalies(s, { eventLinks }).map(a => a.code)

  it('ne signale rien sur un arbre sain', () => {
    expect(codes(etat())).toEqual([])
  })

  it('repère un décès antérieur à la naissance', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '1980-01-01', place: null, parts: [['moi', 'défunt']], title: 'décès' })
    expect(codes(s)).toContain('deces-avant-naissance')
  })

  it('repère un parent né après son enfant', () => {
    const s = etat()
    s.events.push({ id: 'np', type: 'naissance', date: '2000-01-01', place: null, parts: [['pere', 'enfant']], title: 'n' })
    const a = anomalies(s, { eventLinks }).find(x => x.code === 'parent-trop-jeune')
    expect(a).toBeDefined()
    expect(a.message).toContain('après son enfant')
  })

  it('repère un parent trop jeune', () => {
    const s = etat()
    s.events.push({ id: 'np', type: 'naissance', date: '1985-01-01', place: null, parts: [['pere', 'enfant']], title: 'n' })
    expect(codes(s)).toContain('parent-trop-jeune')
  })

  it('accepte un parent de douze ans — la limite est inclusive', () => {
    const s = etat()
    s.events.push({ id: 'np', type: 'naissance', date: '1980-01-01', place: null, parts: [['pere', 'enfant']], title: 'n' })
    expect(codes(s)).not.toContain('parent-trop-jeune')
  })

  it('repère un enfant né après le décès de sa mère', () => {
    const s = etat()
    s.events.push({ id: 'dm', type: 'décès', date: '1991-01-01', place: null, parts: [['mere', 'défunt']], title: 'décès' })
    expect(codes(s)).toContain('naissance-posthume')
  })

  it('tolère une naissance posthume dans l’année pour le père', () => {
    // État réduit à un seul enfant : la sœur de 1995 serait, elle, bien
    // postérieure au décès et masquerait ce que l'on veut vérifier.
    const s = {
      people: [personne('moi', 'Dorian'), personne('pere', 'Jean'), personne('mere', 'Marie')],
      places: [],
      events: [
        { id: 'n1', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'enfant'], ['pere', 'père'], ['mere', 'mère']], title: 'n' },
        { id: 'dp', type: 'décès', date: '1992-01-01', place: null, parts: [['pere', 'défunt']], title: 'décès' }
      ]
    }
    expect(codes(s)).not.toContain('naissance-posthume')
  })

  it('signale au-delà de la tolérance posthume', () => {
    const s = etat()
    s.events.push({ id: 'dp', type: 'décès', date: '1988-01-01', place: null, parts: [['pere', 'défunt']], title: 'décès' })
    expect(codes(s)).toContain('naissance-posthume')
  })

  it('repère une participation postérieure au décès', () => {
    const s = etat()
    s.events.push(
      { id: 'd1', type: 'décès', date: '2000-01-01', place: null, parts: [['moi', 'défunt']], title: 'décès' },
      { id: 'm1', type: 'mariage', date: '2010-01-01', place: null, parts: [['moi', 'époux'], ['soeur', 'épouse']], title: 'mariage' }
    )
    expect(codes(s)).toContain('evenement-apres-deces')
  })

  it('n’accuse pas le décès d’être postérieur à lui-même', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '2000-01-01', place: null, parts: [['moi', 'défunt']], title: 'décès' })
    expect(codes(s)).not.toContain('evenement-apres-deces')
  })

  it('repère une participation antérieure à la naissance', () => {
    const s = etat()
    s.events.push({ id: 'm1', type: 'mariage', date: '1950-01-01', place: null, parts: [['moi', 'époux'], ['soeur', 'épouse']], title: 'mariage' })
    expect(codes(s)).toContain('evenement-avant-naissance')
  })

  it('repère une filiation circulaire sans boucler', () => {
    const s = etat()
    // le père devient l'enfant de son propre fils
    s.events.push({ id: 'boucle', type: 'naissance', date: '1960-01-01', place: null, parts: [['pere', 'enfant'], ['moi', 'père']], title: 'n' })
    expect(codes(s)).toContain('filiation-circulaire')
  })

  it('repère une longévité invraisemblable, comme un doute', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '2150-01-01', place: null, parts: [['moi', 'défunt']], title: 'décès' })
    const a = anomalies(s, { eventLinks }).find(x => x.code === 'longevite')
    expect(a.gravite).toBe('doute')
  })

  it('reprend les événements dont les rôles ne relient personne', () => {
    const s = etat()
    s.events = [{ id: 'x', type: 'naissance', date: '1992-04-17', place: null, parts: [['moi', 'sujet'], ['pere', 'sujet']], title: 'naissance' }]
    expect(codes(s)).toContain('roles-sans-effet')
  })

  it('n’accuse pas une date partielle dont l’intervalle recouvre l’autre', () => {
    const s = etat()
    // décès en 1992 : peut se situer avant comme après le 17 avril, on se tait
    s.events.push({ id: 'd1', type: 'décès', date: '1992', place: null, parts: [['moi', 'défunt']], title: 'décès' })
    expect(codes(s)).not.toContain('deces-avant-naissance')
  })

  it('rattache chaque anomalie à la fiche ou à l’événement à corriger', () => {
    const s = etat()
    s.events.push({ id: 'm1', type: 'mariage', date: '1950-01-01', place: null, parts: [['moi', 'époux'], ['soeur', 'épouse']], title: 'mariage' })
    const a = anomalies(s, { eventLinks }).find(x => x.code === 'evenement-avant-naissance')
    expect(a.personId).toBe('moi')
    expect(a.eventId).toBe('m1')
  })
})

describe('cohérence — faux positifs à ne pas produire', () => {
  const eventLinks = () => true

  it('n’accuse pas un père mort de « participer » à la naissance de son enfant', () => {
    // Cas réel du jeu de démonstration : un père tombé à Verdun, un enfant
    // posthume. La filiation est légitime, seule la tolérance posthume juge.
    const s = {
      people: [personne('enfant', 'Suzanne'), personne('pere', 'Henri')],
      places: [],
      events: [
        { id: 'dp', type: 'décès', date: '1916-06-23', place: null, parts: [['pere', 'défunt']], title: 'décès' },
        { id: 'n1', type: 'naissance', date: '1917-01-20', place: null, parts: [['enfant', 'enfant'], ['pere', 'père']], title: 'naissance' }
      ]
    }
    expect(anomalies(s, { eventLinks })).toEqual([])
  })

  it('signale en revanche une présence réelle après le décès', () => {
    const s = {
      people: [personne('a', 'Anne'), personne('b', 'Bruno')],
      places: [],
      events: [
        { id: 'd', type: 'décès', date: '1916-06-23', place: null, parts: [['a', 'défunt']], title: 'décès' },
        { id: 'm', type: 'mariage', date: '1920-01-01', place: null, parts: [['a', 'époux'], ['b', 'épouse']], title: 'mariage' }
      ]
    }
    expect(anomalies(s, { eventLinks }).map(x => x.code)).toContain('evenement-apres-deces')
  })
})

describe('tri des personnes', () => {
  const s = () => {
    const e = etat()
    e.people.push(personne('flou', 'Anonyme'))   // aucune date connue
    return e
  }
  const trier = (tri) => trierPersonnes(s().people, tri, vitalsIndex(s().events)).map(p => p.name)

  it('classe par naissance, de la plus ancienne à la plus récente', () => {
    // Dorian 1992, Léa 1995 ; Jean et Marie n'ont pas de naissance saisie
    expect(trier('naissance').slice(0, 2)).toEqual(['Dorian', 'Léa'])
  })

  it('inverse l’ordre pour les plus récents', () => {
    expect(trier('recent').slice(0, 2)).toEqual(['Léa', 'Dorian'])
  })

  it('relègue en fin de liste ceux dont la naissance est inconnue, dans les deux sens', () => {
    expect(trier('naissance').slice(-3)).toEqual(['Anonyme', 'Jean', 'Marie'])
    expect(trier('recent').slice(-3)).toEqual(['Anonyme', 'Jean', 'Marie'])
  })

  it('classe alphabétiquement en tenant compte des accents', () => {
    expect(trier('alpha')).toEqual(['Anonyme', 'Dorian', 'Jean', 'Léa', 'Marie'])
  })

  it('départage deux naissances identiques par le nom', () => {
    const e = { people: [personne('b', 'Bernard'), personne('a', 'Alice')], places: [], events: [
      { id: 'n1', type: 'naissance', date: '1990-01-01', place: null, parts: [['b', 'enfant']], title: 'n' },
      { id: 'n2', type: 'naissance', date: '1990-01-01', place: null, parts: [['a', 'enfant']], title: 'n' }
    ] }
    expect(trierPersonnes(e.people, 'naissance', vitalsIndex(e.events)).map(p => p.name)).toEqual(['Alice', 'Bernard'])
  })

  it('ne modifie pas le tableau reçu', () => {
    const avant = s().people.map(p => p.id)
    const p = s().people
    trierPersonnes(p, 'alpha', {})
    expect(p.map(x => x.id)).toEqual(avant)
  })
})

describe('chronologie et recherches', () => {
  it('met les dates inconnues à la fin, pas au début', () => {
    const s = etat()
    s.events.unshift({ id: 'x', type: 'mariage', date: '', place: null, parts: [['moi', 'époux']], title: 'x' }, { id: 'y', type: 'mariage', date: null, place: null, parts: [['moi', 'époux']], title: 'y' })
    expect(eventsOf(s, 'moi').map(e => e.id)).toEqual(['n1', 'x', 'y'])
  })

  it('lit le sexe dans les rôles quand la fiche ne le dit pas', () => {
    expect(sexeDe(etat(), 'pere')).toBe('h')
    expect(sexeDe(etat(), 'mere')).toBe('f')
    expect(sexeDe(etat(), 'moi')).toBe(null)
    expect(sexeDe({ ...etat(), people: [personne('moi', 'x', { sex: 'f' })] }, 'moi')).toBe('f')
  })

  it('n’envoie pas chercher le décès d’un vivant', () => {
    expect(aChercher(['lieu de naissance', 'décès', 'plus de trois événements', 'parents'])).toEqual(['lieu de naissance', 'parents'])
  })
})

describe('doutes', () => {
  const s = () => {
    const e = etat()
    e.people[1].doute = '  1960 ou 1963 ? '
    e.people[2].doute = '   '
    e.events[0].doute = 'Lyon ou Oullins ?'
    e.events.push({ id: 'm', type: 'mariage', date: '1990-06-01', place: null, title: 'mariage', doute: 'le 1er ou le 11 ?', parts: [['pere', 'époux'], ['mere', 'épouse']] })
    e.places[0].doute = 'Quel arrondissement ?'
    return e
  }
  it('réunit ceux des personnes, des événements et des lieux, les plus récents d’abord', () => {
    expect(doutes(s()).map(d => [d.kind, d.id, d.texte])).toEqual([
      ['event', 'n1', 'Lyon ou Oullins ?'], ['event', 'm', 'le 1er ou le 11 ?'],
      ['person', 'pere', '1960 ou 1963 ?'], ['place', 'lyon', 'Quel arrondissement ?']
    ])
  })
  it('une carte signale aussi le doute qui pèse sur la date qu’elle affiche', () => {
    expect(doutesDe(s(), 'moi').map(d => d.id)).toEqual(['n1'])
    expect(doutesDe(s(), 'pere').map(d => d.texte)).toEqual(['1960 ou 1963 ?'])
  })
  it('mais pas celui de la naissance de son enfant, ni celui de son mariage', () => {
    expect(doutesDe(s(), 'mere')).toEqual([])
  })
  it('survit à la correction de l’événement', () => {
    const e = s()
    const d = brouillonDepuis(e, e.events[0])
    expect(appliquer(e, { ...d, note: 'relu' }).events.find(x => x.id === 'n1')).toMatchObject({ note: 'relu', doute: 'Lyon ou Oullins ?' })
  })
})

it('les relations suivent les événements : une nouvelle liste, de nouvelles réponses', () => {
  const e = etat()
  expect(childrenOf(e, 'pere')).toEqual(['moi', 'soeur'])
  expect(childrenOf({ ...e, events: e.events.slice(1) }, 'pere')).toEqual(['soeur'])
  // Ce que l'on reçoit est à soi : le modifier n'altère pas l'index.
  childrenOf(e, 'pere').push('intrus')
  expect(childrenOf(e, 'pere')).toEqual(['moi', 'soeur'])
})
