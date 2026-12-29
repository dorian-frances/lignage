// Les migrations de la famille, déduites des événements : rien à saisir de plus.
// Module pur.
//
// Une naissance situe l'enfant *et* ses parents, un décès situe le défunt. Entre
// deux lieux connus, la personne a bougé : on ne sait pas quand, seulement entre
// quelles dates. Un mariage ne situe pas — on se marie souvent ailleurs que là où
// l'on vit (Las Vegas n'est pas une émigration).

import { decesDe, eventsOf, personById } from './model.js'
import { decouperNom } from './familles.js'
import { liste, nomLieu } from './util.js'

// En deçà, on n'a pas changé de région : la maternité est souvent dans la ville
// d'à côté.
export const RAYON_KM = 30

export const estSitue = (l) => !!l && Number.isFinite(l.lat) && Number.isFinite(l.lon)

export function distanceKm(a, b) {
  const r = Math.PI / 180
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

// Une date en années décimales ; une date partielle vaut le milieu de ce qu'elle
// couvre.
export function anneeDecimale(d) {
  const [y, m, j] = (d || '').split('-').map(Number)
  if (!y) return null
  return y + (m ? (m - 1 + (j ? (j - 1) / 31 : 0.5)) / 12 : 0.5)
}

const situe = (e, role) => e.type !== 'mariage' && role !== 'témoin'

// Retrouver un lieu par son identifiant, sans relire la liste à chaque personne.
const parId = new WeakMap()
const lieuDe = ({ places }, id) => {
  if (!parId.has(places)) parId.set(places, new Map(places.map(l => [l.id, l])))
  return parId.get(places).get(id)
}

// Les lieux où l'on sait qu'une personne a vécu, dans l'ordre. `depuis` et
// `jusque` sont la première et la dernière date où on l'y voit ; `quitte` dit que
// la dernière est celle de son départ.
export function etapes(state, id) {
  const deces = decesDe(state, id)
  const mort = deces ? anneeDecimale(deces.date) : null
  const vues = [], mariages = [], departs = []
  for (const e of eventsOf(state, id)) {
    const role = e.parts.find(p => p[0] === id)[1]
    const an = anneeDecimale(e.date), lieu = lieuDe(state, e.place)
    // Un enfant posthume ne ressuscite pas son père.
    if (an == null || (e !== deces && mort != null && an > mort)) continue
    if (e.type === 'départ') departs.push(an)
    else if (estSitue(lieu)) {
      const v = { an, lieu, eventId: e.id, par: role }
      if (situe(e, role)) vues.push(v)
      else if (e.type === 'mariage' && role !== 'témoin') mariages.push(v)
    }
  }
  // Une exception aux mariages : célébré dans le pays où l'on vivra ensuite,
  // après avoir vécu dans un autre, il prouve que la traversée est faite.
  for (const m of mariages) {
    const k = vues.findIndex(v => v.an > m.an)
    if (k > 0 && m.lieu.pays && vues[k].lieu.pays === m.lieu.pays && vues[k - 1].lieu.pays !== m.lieu.pays) vues.splice(k, 0, { ...m, par: 'mariage' })
  }
  const out = []
  for (const v of vues) {
    const ici = out[out.length - 1]
    if (ici && distanceKm(ici.lieu, v.lieu) < RAYON_KM) ici.jusque = v.an
    else out.push({ lieu: v.lieu, depuis: v.an, jusque: v.an, eventId: v.eventId, par: v.par })
  }
  // Un départ date la fin du séjour en cours, où que soit le port.
  for (const an of departs) {
    const ici = [...out].reverse().find(e => e.depuis <= an)
    if (ici && ici.jusque <= an) Object.assign(ici, { jusque: an, quitte: true })
  }
  return out
}

// Un trajet par changement de lieu, avec l'intervalle où il a eu lieu.
export function trajets(state) {
  return state.people.flatMap(p => {
    const es = etapes(state, p.id)
    return es.slice(1).map((b, i) => ({
      cle: p.id + '|' + b.eventId, personne: p.id, de: es[i].lieu, vers: b.lieu,
      depuis: es[i].jusque, jusque: b.depuis, parti: !!es[i].quitte, eventId: b.eventId
    }))
  }).sort((a, b) => a.jusque - b.jusque)
}

// Où en est un trajet cette année-là : 0 pas encore parti, 1 arrivé. Seule
// l'arrivée est attestée : montrer quelqu'un traverser la mer pendant vingt ans
// serait faux, on ne le met en route que peu avant.
export const EN_ROUTE = 3
export const avancement = (t, an) => {
  // Quand le départ est daté, c'est lui qui met en route.
  const arrivee = t.parti ? Math.min(t.jusque, t.depuis + EN_ROUTE) : t.jusque
  const depart = t.parti ? t.depuis : Math.max(t.depuis, t.jusque - EN_ROUTE)
  return an >= arrivee ? 1 : an <= depart ? 0 : (an - depart) / (arrivee - depart)
}

// Chaque lieu habité, avec son année d'apparition et qui y est passé.
export function foyers(state) {
  const m = new Map()
  for (const p of state.people) for (const e of etapes(state, p.id)) {
    const f = m.get(e.lieu.id) || { lieu: e.lieu, depuis: Infinity, passages: [] }
    f.depuis = Math.min(f.depuis, e.depuis)
    f.passages.push({ personne: p.id, depuis: e.depuis })
    m.set(e.lieu.id, f)
  }
  return [...m.values()].sort((a, b) => b.passages.length - a.passages.length)
}

// Les années à parcourir, avec un peu d'air avant et après.
export function periode(state) {
  const ans = foyers(state).flatMap(f => f.passages.map(p => p.depuis))
  return ans.length ? [Math.floor(Math.min(...ans)) - 1, Math.ceil(Math.max(...ans)) + 1] : null
}

// Ce qui se passe, raconté : une phrase par événement qui fait apparaître
// quelqu'un quelque part. Ceux qui arrivent ou naissent ensemble tiennent dans
// la même.
export function chronique(state) {
  const groupes = new Map()
  for (const p of state.people) etapes(state, p.id).forEach((e, i) => {
    const verbe = e.par === 'enfant' ? 'naît' : e.par === 'défunt' ? 'meurt' : i ? 'arrive' : 'vit'
    const cle = [e.depuis, e.lieu.id, verbe].join()
    const g = groupes.get(cle) || { an: e.depuis, verbe, lieu: e.lieu, personnes: [] }
    g.personnes.push(p.id)
    groupes.set(cle, g)
  })
  const PLURIEL = { naît: 'naissent', meurt: 'meurent', arrive: 'arrivent', vit: 'vivent' }
  const prenom = (id) => decouperNom((personById(state, id) || {}).name).prenoms
  // À date égale, l'arrivée des parents précède la naissance de l'enfant.
  const rang = { vit: 0, arrive: 0, naît: 1, meurt: 2 }
  return [...groupes.values()]
    .sort((a, b) => a.an - b.an || rang[a.verbe] - rang[b.verbe])
    .map(g => ({ an: g.an, personnes: g.personnes, texte: `${liste(g.personnes.map(prenom))} ${g.personnes.length > 1 ? PLURIEL[g.verbe] : g.verbe} à ${nomLieu(g.lieu)}` }))
}

// La vitesse du film, en années par seconde : il s'attarde quand quelqu'un
// voyage, avance quand il se passe autre chose, et file sur les années vides ou
// les siècles passés au même endroit.
export const vitesse = (recit, trajets, an) => {
  const dans = (xs, cle) => { const x = xs.find(y => y[cle] > an); return x ? x[cle] - an : Infinity }
  const trajet = dans(trajets, 'jusque')
  if (trajet <= EN_ROUTE || trajets.some(t => t.parti && an >= t.depuis && an < t.depuis + EN_ROUTE)) return 2.4
  return trajet > 25 ? 40 : dans(recit, 'an') > EN_ROUTE || trajet > 8 ? 9 : 2.4
}

// Les lieux où quelqu'un a vécu mais que la carte ne sait pas placer.
export function aSituer(state) {
  const utiles = new Set(state.events.filter(e => e.place && e.date && e.parts.some(p => situe(e, p[1]))).map(e => e.place))
  return state.places.filter(l => utiles.has(l.id) && !estSitue(l))
}

// Les pays de l'arbre, du plus au moins cité : ils départagent les homonymes.
export function paysFrequents(places) {
  const n = {}
  for (const { pays } of places) if (pays) n[pays] = (n[pays] || 0) + 1
  return Object.keys(n).sort((a, b) => n[b] - n[a])
}
