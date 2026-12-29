import { describe, it, expect } from 'vitest'
import { preparer, occuper, appliquer, obstacle, personneNouvelle, brouillonDepuis, titreAuto } from '../src/brouillon.js'
import { parentsOf, partnersOf } from '../src/model.js'

const p = (id, name, extra = {}) => ({ id, name, sex: null, birth: null, bp: null, death: null, dp: null, job: null, ...extra })
const etat = () => ({
  people: [p('dorian', 'Dorian'), p('jocelyn', 'Jocelyn'), p('carole', 'Carole'), p('guillaume', 'Guillaume')],
  places: [{ id: 'reims', name: 'Reims', region: '' }],
  events: [{ id: 'n1', type: 'naissance', date: '1999-12-11', place: 'reims', title: 'Naissance Dorian', note: '', source: 'acte', created_at: 'x', parts: [['dorian', 'enfant'], ['jocelyn', 'père'], ['carole', 'mère']] }]
})

describe('brouillon préparé depuis la sélection', () => {
  it('propose le conjoint connu comme autre parent d’un enfant', () => {
    const b = preparer(etat(), 'enfant', 'carole')
    expect(b.places['mère'].id).toBe('carole')
    expect(b.places['père'].id).toBe('jocelyn')
    expect(b.focus).toBe('enfant')
  })

  it('ne devine pas l’autre parent entre plusieurs unions', () => {
    const s = etat()
    s.events.push({ id: 'n2', type: 'naissance', date: null, place: null, title: 'n', parts: [['guillaume', 'père'], ['carole', 'mère']] })
    expect(preparer(s, 'enfant', 'carole').places['père']).toBe(null)
  })

  it('complète la naissance existante quand on ajoute les parents', () => {
    const s = etat()
    s.events[0].parts = [['dorian', 'enfant']]
    const b = preparer(s, 'parents', 'dorian')
    expect(b).toMatchObject({ id: 'n1', existe: true, focus: 'père' })
  })

  it('propose de marier les parents d’un même enfant', () => {
    const b = preparer(etat(), 'mariage', 'jocelyn')
    expect([b.places['époux'].id, b.places['épouse'].id]).toEqual(['jocelyn', 'carole'])
  })

  it('rouvre le décès déjà saisi', () => {
    const s = etat()
    s.events.push({ id: 'd1', type: 'décès', date: '2020', place: null, title: 'd', parts: [['jocelyn', 'défunt']] })
    expect(preparer(s, 'décès', 'jocelyn')).toMatchObject({ id: 'd1', existe: true })
  })
})

describe('on ne naît qu’une fois', () => {
  // Le doublon constaté dans les données : deux naissances pour Dorian.
  it('rouvre la naissance existante au lieu d’en créer une seconde', () => {
    const s = etat()
    const b = occuper(s, preparer(s, 'naissance', null), 'enfant', { id: 'dorian', nom: 'Dorian' })
    expect(b).toMatchObject({ id: 'n1', reprise: true, date: '11 décembre 1999' })
    expect(appliquer(s, b).events).toHaveLength(1)
  })

  it('garde ce qui vient d’être saisi là où l’événement était muet', () => {
    const s = etat()
    s.events[0].place = null
    const b = occuper(s, { ...preparer(s, 'naissance', null), lieu: 'Épernay', date: '1998' }, 'enfant', { id: 'dorian', nom: 'Dorian' })
    expect(b.lieu).toBe('Épernay')
    expect(b.date).toBe('11 décembre 1999')
  })
})

describe('enregistrement d’un brouillon', () => {
  const remplir = (s, champs = {}) => ({
    ...preparer(s, 'naissance', null), date: '25 août 2003', lieu: 'reims', ...champs,
    places: { enfant: personneNouvelle('Zoé Essai'), père: { id: 'jocelyn', nom: 'Jocelyn' }, mère: personneNouvelle('Anne Durand') }
  })

  it('crée d’un coup les personnes et les liens, sans toucher à l’état d’origine', () => {
    const s = etat(), avant = JSON.stringify(s)
    const suite = appliquer(s, remplir(s))
    const zoe = suite.people.find(x => x.name === 'Zoé Essai')
    expect(parentsOf(suite, zoe.id)).toHaveLength(2)
    expect(partnersOf(suite, 'jocelyn')).toHaveLength(2)
    expect(suite.events.at(-1)).toMatchObject({ date: '2003-08-25', place: 'reims', title: 'Naissance de Zoé Essai' })
    expect(JSON.stringify(s)).toBe(avant)
  })

  it('réutilise un lieu connu, et n’en crée qu’à défaut', () => {
    const s = etat()
    expect(appliquer(s, remplir(s)).places).toHaveLength(1)
    expect(appliquer(s, remplir(s, { lieu: 'Oran' })).places.map(l => l.name)).toEqual(['Reims', 'Oran'])
  })

  it('rouvrir puis enregistrer sans rien changer ne change rien', () => {
    const s = etat()
    s.events[0].parts.push(['guillaume', 'témoin'])
    expect(appliquer(s, brouillonDepuis(s, s.events[0]))).toEqual(s)
  })

  it('conserve les personnes et le type d’un événement hors des trois types', () => {
    const s = etat()
    s.events.push({ id: 'x', type: 'embauche', date: '2009', place: null, title: 'pige', note: '', source: '', parts: [['dorian', 'sujet']] })
    const b = brouillonDepuis(s, s.events[1])
    expect(obstacle(b)).toBe(null)
    expect(appliquer(s, b).events[1]).toEqual(s.events[1])
  })
})

describe('ce qui empêche d’enregistrer', () => {
  it('réclame les personnes sans qui l’événement ne relierait rien', () => {
    expect(obstacle(preparer(etat(), 'naissance', null))).toMatch(/manque/)
    const b = preparer(etat(), 'mariage', 'guillaume')
    expect(obstacle(b)).toBe("Il manque l'épouse.")
  })
  it('accepte une naissance sans parents connus : c’est une souche', () => {
    expect(obstacle(preparer(etat(), 'naissance', 'guillaume'))).toBe(null)
  })
  it('refuse une date impossible et deux places pour une même personne', () => {
    const b = preparer(etat(), 'naissance', 'guillaume')
    expect(obstacle({ ...b, date: '31 février 1900' })).toMatch(/Date/)
    expect(obstacle({ ...b, places: { ...b.places, père: b.places.enfant } })).toMatch(/deux places/)
  })
})

describe('titre proposé', () => {
  it('élide et nomme les deux époux', () => {
    expect(titreAuto({ type: 'naissance', places: { enfant: { nom: 'Inès' } } })).toBe("Naissance d'Inès")
    expect(titreAuto({ type: 'mariage', places: { époux: { nom: 'Paul' }, épouse: { nom: 'Anne' } } })).toBe("Mariage de Paul et d'Anne")
  })
})
