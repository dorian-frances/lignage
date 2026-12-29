// Cœur du modèle : toutes les relations et les dates sont *déduites* des
// événements. Aucune dépendance à Preact ni au DOM — ce module est le contrat
// que couvrent les tests.
//
// Un « état » est un simple objet { people, events, places }.

const personnes = new WeakMap()
export function personById({ people }, id) {
  // La longueur protège d'une liste complétée sur place.
  let m = personnes.get(people)
  if (!m || m.size !== people.length) personnes.set(people, m = new Map(people.map(p => [p.id, p])))
  return m.get(id)
}
export const placeById = (state, id) => state.places.find(p => p.id === id)

// Les relations se relisent des centaines de fois par calcul de l'arbre : on les
// range une fois par liste d'événements. Une modification crée toujours une
// nouvelle liste (cf. `App.modifier`) ; c'est ce qui invalide l'index. Ne jamais
// modifier `events` sur place.
const index = new WeakMap()
const PARENT = (r) => r === 'père' || r === 'mère'
const EPOUX = (r) => r === 'époux' || r === 'épouse'

function relations({ events }) {
  let r = index.get(events)
  if (r) return r
  r = { naissance: new Map(), deces: new Map(), enfants: new Map(), conjoints: new Map(), partenaires: new Map(), participe: new Map() }
  const ranger = (m, cle, v) => { const xs = m.get(cle); if (xs) xs.push(v); else m.set(cle, [v]) }
  const premier = (m, cle, v) => { if (!m.has(cle)) m.set(cle, v) }
  const lies = []
  for (const e of events) {
    for (const id of new Set(e.parts.map(p => p[0]))) ranger(r.participe, id, e)
    if (e.type === 'naissance') {
      const ps = e.parts.filter(p => PARENT(p[1])).map(p => p[0])
      const enfant = (e.parts.find(p => p[1] === 'enfant') || [])[0]
      for (const p of e.parts) if (p[1] === 'enfant') premier(r.naissance, p[0], e)
      if (enfant) for (const p of new Set(ps)) ranger(r.enfants, p, enfant)
      lies.push(ps)
    } else if (e.type === 'décès') {
      for (const p of e.parts) if (p[1] === 'défunt') premier(r.deces, p[0], e)
    } else if (e.type === 'mariage') {
      const ps = e.parts.filter(p => EPOUX(p[1])).map(p => p[0])
      for (const a of new Set(ps)) for (const b of ps) if (a !== b) ranger(r.conjoints, a, b)
    }
  }
  // Les conjoints d'abord, puis l'autre parent d'un même enfant.
  for (const [a, bs] of r.conjoints) r.partenaires.set(a, new Set(bs))
  for (const ps of lies) for (const a of ps) for (const b of ps) {
    if (a === b) continue
    if (!r.partenaires.has(a)) r.partenaires.set(a, new Set())
    r.partenaires.get(a).add(b)
  }
  index.set(events, r)
  return r
}

// Les parents d'une personne : les rôles « père »/« mère » de la naissance où
// elle figure comme « enfant ».
export function parentsOf(state, id) {
  const e = naissanceDe(state, id)
  return e ? e.parts.filter(p => PARENT(p[1])).map(p => p[0]) : []
}

export const naissanceDe = (state, id) => relations(state).naissance.get(id)
export const decesDe = (state, id) => relations(state).deces.get(id)

// 'h', 'f' ou null. À défaut d'être saisi sur la fiche, le sexe se lit dans les
// rôles tenus : on ne le redemande jamais.
export function sexeDe(state, id) {
  const p = personById(state, id)
  if (p && p.sex) return p.sex
  for (const e of relations(state).participe.get(id) || []) for (const [qui, role] of e.parts) {
    if (qui !== id) continue
    if (role === 'père' || role === 'époux') return 'h'
    if (role === 'mère' || role === 'épouse') return 'f'
  }
  return null
}

export const childrenOf = (state, id) => [...(relations(state).enfants.get(id) || [])]

// Les conjoints déclarés : uniquement via un mariage.
export const spousesOf = (state, id) => [...(relations(state).conjoints.get(id) || [])]

// Les personnes à placer côte à côte dans l'arbre : les conjoints, mais aussi
// les parents d'un même enfant — un couple existe sans acte de mariage.
export const partnersOf = (state, id) => [...(relations(state).partenaires.get(id) || [])]

export function siblingsOf(state, id) {
  const ps = parentsOf(state, id)
  if (!ps.length) return []
  const s = new Set()
  ps.forEach(p => childrenOf(state, p).forEach(c => { if (c !== id) s.add(c) }))
  return [...s]
}

// Une date inconnue n'a pas de place dans une chronologie : elle va à la fin.
export const parDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999')

export function eventsOf(state, id) {
  return [...(relations(state).participe.get(id) || [])].sort(parDate)
}

// Naissance et décès appartiennent aux événements, pas à la fiche : saisir
// l'événement suffit à dater la carte d'identité.
export function vitalsIndex(events) {
  const m = {}
  const subject = (e, role) => (e.parts.find(p => p[1] === role) || e.parts.find(p => p[1] === 'sujet') || [])[0]
  for (const e of events) {
    if (e.type === 'naissance') {
      const who = subject(e, 'enfant')
      if (who && !(m[who] || {}).birth) m[who] = { ...m[who], birth: e.date || null, bp: e.place || null }
    } else if (e.type === 'décès') {
      const who = subject(e, 'défunt')
      if (who && !(m[who] || {}).death) m[who] = { ...m[who], death: e.date || null, dp: e.place || null }
    }
  }
  return m
}

// Fiche enrichie des dates déduites. Les champs stockés servent de repli
// (données importées ou saisies avant que l'événement n'existe).
export function datedPerson(person, vitals) {
  if (!person) return person
  const v = (vitals || {})[person.id] || {}
  return {
    ...person,
    birth: v.birth || person.birth || null, bp: v.bp || person.bp || null,
    death: v.death || person.death || null, dp: v.dp || person.dp || null
  }
}

// Complétude d'un dossier : la part des informations attendues effectivement
// renseignées. Les critères s'appliquent à la fiche *datée* — la naissance vit
// dans l'événement, pas dans `p.birth`.
//
// Le mariage n'en fait volontairement pas partie : un couple peut divorcer, si
// bien qu'un conjoint « actuel » n'est pas une information qu'un dossier
// puisse détenir. Le mariage reste un événement de la chronologie, et continue
// de rapprocher deux personnes dans l'arbre (cf. `partnersOf`).
export const CRITERES_DOSSIER = [
  { cle: 'naissance', label: 'date de naissance', tenu: (v) => !!v.birth },
  { cle: 'lieu', label: 'lieu de naissance', tenu: (v) => !!v.bp },
  { cle: 'décès', label: 'décès', tenu: (v) => !!v.death },
  { cle: 'profession', label: 'profession', tenu: (v) => !!v.job },
  { cle: 'parents', label: 'parents', tenu: (v, ctx) => ctx.parents.length > 0 },
  { cle: 'événements', label: 'plus de trois événements', tenu: (v, ctx) => ctx.events.length > 3 }
]

// Renvoie le pourcentage et la liste de ce qui manque — l'un ne va pas sans
// l'autre : un chiffre seul n'apprend rien à qui cherche quoi compléter.
export function completude(state, person, vitals) {
  if (!person) return { pct: 0, manquants: CRITERES_DOSSIER.map(c => c.label) }
  const v = datedPerson(person, vitals)
  const ctx = { parents: parentsOf(state, person.id), events: eventsOf(state, person.id) }
  const manquants = CRITERES_DOSSIER.filter(c => !c.tenu(v, ctx))
  const pct = Math.round(((CRITERES_DOSSIER.length - manquants.length) / CRITERES_DOSSIER.length) * 100)
  return { pct, manquants: manquants.map(c => c.label) }
}

// Ce qu'il vaut la peine de chercher, parmi ce qui manque : on ne part pas en
// quête du décès d'un vivant, ni d'événements pour faire nombre.
export const aChercher = (manquants) => manquants.filter(m => m !== 'décès' && m !== 'plus de trois événements')

// ---- tri des personnes ----
//
// L'ordre par naissance s'appuie sur les dates *déduites* : trier sur le champ
// stocké ne classerait rien, puisqu'il est vide pour toute fiche saisie dans
// l'application. Une personne sans date connue passe en fin de liste, quel que
// soit le sens — elle n'a pas de place légitime dans une chronologie.
export function trierPersonnes(people, tri, vitals) {
  const naissance = (p) => (vitals[p.id] || {}).birth || p.birth || null
  const parNom = (a, b) => (a.name || '').localeCompare(b.name || '', 'fr')

  if (tri === 'alpha') return people.slice().sort(parNom)

  const sens = tri === 'recent' ? -1 : 1
  return people.slice().sort((a, b) => {
    const na = naissance(a), nb = naissance(b)
    if (!na && !nb) return parNom(a, b)
    if (!na) return 1
    if (!nb) return -1
    return na === nb ? parNom(a, b) : (na < nb ? -sens : sens)
  })
}

// ---- contrôles de cohérence ----
//
// Un arbre se dégrade silencieusement : une date saisie de travers ne se voit
// pas, et fausse ensuite tout ce qui en est déduit. Ces contrôles ne portent
// que sur des contradictions *factuelles*, décelables par le calcul — jamais
// sur ce qui serait seulement inhabituel.
//
// Principe directeur : ne rien signaler dont on ne soit certain. Une date
// partielle couvre un intervalle (« 1992 » va du 1ᵉʳ janvier au 31 décembre) ;
// on n'accuse que si les intervalles ne peuvent pas se recouvrir.

const dateParts = (d) => {
  const [y, m, j] = (d || '').split('-')
  return [y ? +y : null, m ? +m : null, j ? +j : null]
}

// Bornes d'une date éventuellement partielle, en AAAAMMJJ comparable.
const bornes = (d) => {
  const [y, m, j] = dateParts(d)
  if (y == null) return null
  if (m == null) return [y * 10000 + 101, y * 10000 + 1231]
  if (j == null) return [y * 10000 + m * 100 + 1, y * 10000 + m * 100 + 31]
  const v = y * 10000 + m * 100 + j
  return [v, v]
}

// `a` est-il certainement postérieur à `b` ? Faux dès qu'un doute subsiste.
const surementApres = (a, b) => {
  const A = bornes(a), B = bornes(b)
  return !!(A && B) && A[0] > B[1]
}

const ecartAnnees = (a, b) => {
  const [ya] = dateParts(a), [yb] = dateParts(b)
  return ya != null && yb != null ? yb - ya : null
}

export const AGE_PARENT_MIN = 12
export const LONGEVITE_MAX = 120
// Un enfant peut naître après la mort de son père : on ne signale qu'au-delà
// d'une année pleine, la précision des dates ne permettant pas mieux.
const TOLERANCE_POSTHUME_ANS = 1

// Une personne est-elle son propre ancêtre ? Une filiation circulaire ferait
// diverger tout parcours de l'arbre, il faut la détecter explicitement.
function ancetreDeLuiMeme(state, id) {
  const vus = new Set()
  const pile = [...parentsOf(state, id)]
  while (pile.length) {
    const n = pile.pop()
    if (n === id) return true
    if (vus.has(n)) continue
    vus.add(n)
    pile.push(...parentsOf(state, n))
  }
  return false
}

// Renvoie la liste des anomalies, chacune rattachée à la personne ou à
// l'événement où l'utilisateur pourra la corriger.
export function anomalies(state, options = {}) {
  const eventLinks = options.eventLinks || (() => true)
  const vitals = vitalsIndex(state.events)
  const out = []
  const ajout = (a) => out.push(a)

  for (const personne of state.people) {
    const v = datedPerson(personne, vitals)

    if (v.birth && v.death && surementApres(v.birth, v.death)) {
      ajout({ code: 'deces-avant-naissance', gravite: 'erreur', personId: personne.id,
        message: `${v.name} : le décès (${v.death}) précède la naissance (${v.birth})` })
    }

    const duree = v.birth && v.death ? ecartAnnees(v.birth, v.death) : null
    if (duree != null && duree > LONGEVITE_MAX) {
      ajout({ code: 'longevite', gravite: 'doute', personId: personne.id,
        message: `${v.name} aurait vécu ${duree} ans` })
    }

    if (ancetreDeLuiMeme(state, personne.id)) {
      ajout({ code: 'filiation-circulaire', gravite: 'erreur', personId: personne.id,
        message: `${v.name} est son propre ancêtre` })
      continue // les contrôles de filiation qui suivent boucleraient
    }

    // Rapport aux parents, par le rôle porté dans la naissance — c'est lui qui
    // dit s'il s'agit du père ou de la mère, pas le champ `sex`.
    const naissance = naissanceDe(state, personne.id)
    if (naissance && v.birth) {
      for (const [parentId, role] of naissance.parts.filter(p => p[1] === 'père' || p[1] === 'mère')) {
        const parent = datedPerson(personById(state, parentId), vitals)
        if (!parent) continue

        const age = parent.birth ? ecartAnnees(parent.birth, v.birth) : null
        if (age != null && age < AGE_PARENT_MIN) {
          ajout({ code: 'parent-trop-jeune', gravite: 'erreur', personId: parentId, eventId: naissance.id,
            message: age < 0
              ? `${parent.name} est né·e après son enfant ${v.name}`
              : `${parent.name} aurait eu ${age} ans à la naissance de ${v.name}` })
        }

        if (parent.death) {
          const posthume = ecartAnnees(parent.death, v.birth)
          const trop = role === 'mère'
            ? surementApres(v.birth, parent.death)
            : posthume != null && posthume > TOLERANCE_POSTHUME_ANS
          if (trop) {
            ajout({ code: 'naissance-posthume', gravite: 'erreur', personId: parentId, eventId: naissance.id,
              message: `${v.name} naît (${v.birth}) après le décès de ${role === 'mère' ? 'sa mère' : 'son père'} ${parent.name} (${parent.death})` })
          }
        }
      }
    }
  }

  for (const e of state.events) {
    if (!eventLinks(e.type, e.parts.map(p => p[1]))) {
      ajout({ code: 'roles-sans-effet', gravite: 'doute', eventId: e.id,
        message: `« ${e.title} » n'apparaît pas dans l'arbre : rôles à compléter` })
    }
    if (!e.date) continue
    for (const [id, role] of e.parts) {
      const v = datedPerson(personById(state, id), vitals)
      if (!v) continue
      // Un père nommé dans une naissance n'y « participe » pas : il peut être
      // mort avant. Ce cas relève du contrôle de naissance posthume, qui sait
      // le tolérer — l'inclure ici produirait un doublon fautif.
      if (e.type === 'naissance' && (role === 'père' || role === 'mère')) continue
      // Le décès lui-même a évidemment lieu après la vie : on l'excepte.
      if (v.death && e.type !== 'décès' && surementApres(e.date, v.death)) {
        ajout({ code: 'evenement-apres-deces', gravite: 'erreur', personId: id, eventId: e.id,
          message: `${v.name} participe à « ${e.title} » (${e.date}) après son décès (${v.death})` })
      }
      // La naissance date la personne : elle ne peut pas lui être antérieure.
      if (v.birth && e.type !== 'naissance' && surementApres(v.birth, e.date)) {
        ajout({ code: 'evenement-avant-naissance', gravite: 'erreur', personId: id, eventId: e.id,
          message: `${v.name} participe à « ${e.title} » (${e.date}) avant sa naissance (${v.birth})` })
      }
    }
  }

  return out
}

// Insertion ou mise à jour en place : un événement modifié ne doit jamais
// produire de doublon.
export function upsertEvent(events, ev) {
  return events.some(e => e.id === ev.id)
    ? events.map(e => e.id === ev.id ? ev : e)
    : events.concat([ev])
}

// Suppression d'une personne : on la détache de ses événements et on retire
// ceux qui n'ont plus aucun participant. Les autres fiches sont intactes —
// les liens reposent sur les identifiants, jamais sur les noms.
export function detachPerson(state, id) {
  const events = state.events
    .map(e => ({ ...e, parts: e.parts.filter(x => x[0] !== id) }))
    .filter(e => e.parts.length)
  return { people: state.people.filter(p => p.id !== id), events }
}

// ---- doutes ----
//
// Un doute est un texte libre posé sur une personne, un événement ou un lieu :
// ce que l'on hésite à croire, et pourquoi. Contrairement aux incohérences, rien
// ne le calcule.

const texteDoute = (x) => ((x && x.doute) || '').trim()

// Tous les doutes, des plus récents aux plus anciens : ceux que la mémoire
// familiale peut encore lever viennent en premier.
export function doutes(state, vitals = vitalsIndex(state.events)) {
  const out = []
  for (const p of state.people) if (texteDoute(p)) out.push({ kind: 'person', id: p.id, nom: p.name, texte: texteDoute(p), date: datedPerson(p, vitals).birth })
  for (const e of state.events) if (texteDoute(e)) out.push({ kind: 'event', id: e.id, nom: e.title, texte: texteDoute(e), date: e.date })
  for (const l of state.places) if (texteDoute(l)) out.push({ kind: 'place', id: l.id, nom: l.name, texte: texteDoute(l), date: null })
  return out.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
}

// Ce que sa carte doit signaler : le doute posé sur la personne, et ceux qui
// pèsent sur sa naissance ou son décès, puisque la carte en affiche les dates.
export const doutesDe = (state, id) => [
  { kind: 'person', id, texte: texteDoute(personById(state, id)) },
  ...[naissanceDe(state, id), decesDe(state, id)].filter(Boolean).map(e => ({ kind: 'event', id: e.id, nom: e.title, texte: texteDoute(e) }))
].filter(d => d.texte)
