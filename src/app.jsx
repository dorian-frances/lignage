import { Component } from 'preact'
import * as db from './db.js'
import { seedPeople, seedEvents, seedPlaces } from './seed.js'
import { slug, eventLinks, life, dateLongue, de } from './util.js'
import * as M from './model.js'
import * as B from './brouillon.js'
import { layoutTree, liensArbre, empreinte } from './tree.js'
import { familles, parActualite } from './familles.js'
import { layoutFrise } from './frise.js'
import { voisin } from './navigation.js'
import { actionDe, RACCOURCIS } from './raccourcis.js'
import { Tableau } from './components/tableau.jsx'
import { Carte } from './components/carte.jsx'
import { Accueil } from './components/accueil.jsx'
import { Entete } from './components/entete.jsx'
import { Outils } from './components/outils.jsx'
import { Fiche } from './components/fiche.jsx'
import { Composeur } from './components/composeur.jsx'
import { Recherche } from './components/recherche.jsx'
import { Frise } from './components/frise.jsx'
import { Aide } from './components/aide.jsx'

const HISTORIQUE_MAX = 100
const DELAI_APERCU = 120
const CONTENU = ['people', 'events', 'places']
const contenu = (s) => Object.fromEntries(CONTENU.map(k => [k, s[k]]))

// Ne recalcule que si l'un des arguments a changé d'identité.
const memo = (f) => {
  let cle = [], val
  return (...args) => {
    if (args.length !== cle.length || args.some((a, i) => a !== cle[i])) { val = f(...args); cle = args }
    return val
  }
}

export class App extends Component {
  state = {
    loading: true, loadError: null, saveError: null,
    theme: localStorage.getItem('lignage-tableau') || 'blanc',
    trees: [], tree: null, people: [], events: [], places: [],
    sel: null,          // { kind: 'person' | 'event' | 'place', id }
    brouillon: null,    // événement en cours de saisie
    apercu: null,       // le même, tel que le tableau le dessine : un peu en retard
    calque: null,       // 'recherche' | 'aide' | 'incoherences'
    frise: false, carte: false, famille: null, edition: null, message: null,
    pointage: null      // lieu que l'on est en train de montrer sur la carte
  }
  passe = []
  futur = []

  componentDidMount() {
    window.addEventListener('keydown', this.onKey)
    this.initTrees()
  }
  componentWillUnmount() { window.removeEventListener('keydown', this.onKey) }

  // Redessiner l'arbre à chaque lettre ferait attendre le clavier : l'aperçu ne
  // suit que lorsque la frappe marque une pause.
  componentDidUpdate(_, avant) {
    const { brouillon } = this.state
    if (brouillon === avant.brouillon) return
    clearTimeout(this._apercu)
    if (!brouillon) return this.setState({ apercu: null })
    this._apercu = setTimeout(() => this.setState({ apercu: brouillon }), avant.brouillon ? DELAI_APERCU : 0)
  }

  // ---- arbres ----

  async initTrees() {
    try {
      const trees = await db.listTrees()
      this.setState({ loadError: null })
      const last = trees.find(t => t.id === db.getLastTree())
      if (last) this.openTree(last, trees)
      else this.setState({ trees, loading: false })
    } catch (err) {
      console.error('[lignage] chargement des arbres impossible', err)
      this.setState({ loading: false, loadError: String(err.message || err) })
    }
  }

  async openTree(tree, trees) {
    db.setTree(tree.id)
    db.rememberTree(tree.id)
    this.passe = []
    this.futur = []
    this.setState({ tree, trees: trees || this.state.trees, loading: true })
    try {
      const { people, events, places } = await db.loadAll()
      this.setState({ people, events, places, sel: null, brouillon: null, calque: null, famille: null, pointage: null, loading: false, loadError: null, saveError: null })
    } catch (err) {
      console.error('[lignage] chargement impossible', err)
      // Retour à l'accueil : laisser l'arbre ouvert et vide inviterait à saisir
      // par-dessus des données qui n'ont simplement pas pu être lues.
      db.setTree(null)
      this.setState({ tree: null, loading: false, loadError: String(err.message || err) })
    }
  }

  closeTree() {
    db.forgetLastTree()
    db.setTree(null)
    this.setState({ tree: null, people: [], events: [], places: [], sel: null, brouillon: null, calque: null, frise: false, carte: false, famille: null, pointage: null })
  }

  async createTree(name) {
    try {
      const tree = await db.createTree({ id: slug(name), name: name.trim() })
      this.openTree(tree, this.state.trees.concat([tree]))
    } catch (err) {
      this.setState({ loadError: String(err.message || err) })
    }
  }

  async deleteTree(id) {
    try {
      await db.deleteTree(id)
    } catch (err) {
      return this.setState({ loadError: String(err.message || err) })
    }
    if (db.getLastTree() === id) db.forgetLastTree()
    this.setState(s => ({ trees: s.trees.filter(t => t.id !== id) }))
  }

  // ---- lecture ----

  P(id) { return this.vu().people.find(p => p.id === id) }
  L(id) { return this.state.places.find(p => p.id === id) }
  E(id) { return this.state.events.find(e => e.id === id) }

  _vitals = memo((events) => M.vitalsIndex(events))
  vitals() { return this._vitals(this.state.events) }
  dated(p) { return M.datedPerson(p, this.vitals()) }

  // Le contrôle parcourt tout l'arbre : il n'a pas à tourner à chaque frappe.
  _anomalies = memo((people, events) => M.anomalies({ people, events }, { eventLinks })
    .sort((a, b) => (a.gravite === 'erreur' ? 0 : 1) - (b.gravite === 'erreur' ? 0 : 1)))
  _doutes = memo((people, events, places) => M.doutes({ people, events, places }))
  doutes() { const s = this.state; return this._doutes(s.people, s.events, s.places) }
  _parActualite = memo(parActualite)
  famillesParActualite() { const d = this.disposition(); return this._parActualite(d.familles.liste, d.vitals) }
  _frise = memo((people, events, vitals) => layoutFrise(people, events, { vitals }))
  planFrise() { return this._frise(this.state.people, this.state.events, this.vitals()) }
  // Par personne et par événement, pour que le tableau n'ait pas à les chercher.
  _erreurs = memo((liste) => { const m = new Map(); for (const a of liste) if (a.personId && !m.has(a.personId)) m.set(a.personId, a); return m })
  erreurs() { return this._erreurs(this.anomalies()) }
  _douteux = memo((liste) => new Map(liste.filter(d => d.kind === 'event').map(d => [d.id, d.texte])))
  doutesEvenements() { return this._douteux(this.doutes()) }
  anomalies() { return this._anomalies(this.state.people, this.state.events) }

  // Ce que montre le tableau : l'arbre tel qu'il serait une fois le brouillon
  // enregistré, dès que celui-ci tient debout.
  _vu = memo((people, events, places, b) => {
    const etat = { people, events, places }
    return b && !B.obstacle(b) ? B.appliquer(etat, b) : etat
  })
  vu() { const s = this.state; return this._vu(s.people, s.events, s.places, s.brouillon ? s.apercu : null) }

  // Le placement est le calcul le plus lourd de l'application : on ne le refait
  // que si son empreinte change, pas à chaque frappe dans une note.
  _disposition = memo((people, events) => {
    const etat = { people, events }
    const v = M.vitalsIndex(events)
    const cle = empreinte(people, events, v)
    if (cle !== this._cle) {
      this._cle = cle
      this._plan = layoutTree(people.map(p => M.datedPerson(p, v)), {
        parentsOf: (id) => M.parentsOf(etat, id),
        childrenOf: (id) => M.childrenOf(etat, id),
        spousesOf: (id) => M.partnersOf(etat, id)
      })
    }
    const noms = cle + people.map(p => p.name).join('|')
    if (noms !== this._noms) { this._noms = noms; this._familles = familles(etat) }
    return { ...this._plan, vitals: v, familles: this._familles }
  })
  disposition() { const v = this.vu(); return this._disposition(v.people, v.events) }
  _liens = memo((pos, events) => liensArbre(pos, events))
  liens(pos) { return this._liens(pos, this.vu().events) }

  // Ce que commandent le zoom et le cadrage : la carte si elle est ouverte.
  surface() { return this.state.carte ? this.carte : this.tableau }

  // ---- sélection ----

  // `cadrer` : amener la carte à l'écran. Inutile après un clic, puisqu'on
  // vient de la viser.
  choisir(kind, id, { cadrer = true } = {}) {
    this.setState({ sel: id ? { kind, id } : null, calque: null, edition: null }, () => {
      if (id && cadrer && this.surface()) this.surface().montrerSelection()
    })
  }

  // ---- clavier ----

  onKey = (e) => {
    const S = this.state
    if (!S.tree || S.loading) return
    const action = actionDe(e)
    if (!action) return
    const saisie = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range'
    // En saisie, les lettres appartiennent au champ. Les calques et le composeur
    // gèrent leurs propres touches.
    if (saisie && action !== 'fermer' && !(action === 'chercher' && (e.metaKey || e.ctrlKey))) return
    if (e.key === 'Enter' && e.target.tagName === 'BUTTON' && !e.target.classList.contains('carte')) return
    // Espace n'appartient au bouton que si l'on y est arrivé au clavier.
    if (action === 'lecture' && (!S.carte || (e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible')))) return
    if ((S.brouillon || S.calque === 'recherche') && !['fermer', 'chercher', 'tout', 'zoomer', 'dezoomer'].includes(action)) return
    e.preventDefault()
    this.faire(action)
  }

  // Toutes les commandes de l'application passent ici, qu'elles viennent d'une
  // touche, de la barre d'outils ou de la recherche.
  faire(action) {
    const S = this.state
    const selP = S.sel && S.sel.kind === 'person' ? S.sel.id : null
    const basculer = (c) => this.setState({ calque: S.calque === c ? null : c })
    switch (action) {
      case 'naissance': case 'mariage': case 'décès': return this.ouvrirBrouillon(action)
      case 'enfant': case 'parents':
        return selP ? this.ouvrirBrouillon(action) : this.dire('Sélectionne d’abord une personne.')
      case 'haut': case 'bas': case 'gauche': case 'droite': {
        // Sur la carte, gauche et droite remontent et descendent le temps.
        if (S.carte && (action === 'gauche' || action === 'droite')) return this.carte.pas(action === 'droite' ? 1 : -1)
        if (S.carte && !selP) return
        const { pos } = this.disposition()
        const id = selP ? voisin(S, pos, selP, action, this._venu) : this.tableau.carteAuCentre()
        if (!id) return
        // ↑ puis ↓ ramène d'où l'on vient, et pas chez un frère.
        this._venu = selP
        this.choisir('person', id)
        return
      }
      case 'chercher': return basculer('recherche')
      case 'aide': return basculer('aide')
      case 'incoherences': return basculer('incoherences')
      case 'frise': return this.setState({ frise: !S.frise, carte: false, pointage: null })
      case 'carte': return this.setState({ carte: !S.carte, frise: false, pointage: null })
      case 'lecture': return this.carte && this.carte.basculerLecture()
      case 'theme': return this.basculerTheme()
      case 'tout': return this.surface().toutVoir()
      case 'selection': return this.surface().zoomerSelection()
      case 'zoomer': return this.surface().zoomer(1.3)
      case 'dezoomer': return this.surface().zoomer(1 / 1.3)
      case 'modifier':
        if (S.sel && S.sel.kind === 'event') return this.rouvrir(S.sel.id)
        return S.sel && this.setState({ edition: 'name' })
      case 'douter': return S.sel ? this.setState({ edition: 'doute' }) : this.dire('Sélectionne d’abord une carte ou un trait.')
      case 'supprimer': return this.supprimerSelection()
      case 'annuler': return this.annuler()
      case 'retablir': return this.retablir()
      case 'fermer':
        if (S.calque) return this.setState({ calque: null })
        if (S.pointage) return this.setState({ pointage: null })
        if (S.brouillon) return this.setState({ brouillon: null, message: null })
        if (S.edition) return this.setState({ edition: null })
        if (S.sel) return this.setState({ sel: null })
        if (S.famille) return this.setState({ famille: null })
        return this.setState({ frise: false, carte: false })
    }
  }

  basculerTheme() {
    const theme = this.state.theme === 'blanc' ? 'noir' : 'blanc'
    localStorage.setItem('lignage-tableau', theme)
    this.setState({ theme })
  }

  dire(texte, annulable = false) {
    clearTimeout(this._minuterie)
    this.setState({ message: { texte, annulable } })
    this._minuterie = setTimeout(() => this.setState({ message: null }), annulable ? 7000 : 3500)
  }

  // ---- modifications ----
  // Optimistes : l'écran d'abord, le disque ensuite. Toutes passent par
  // `modifier`, ce qui les rend annulables.

  modifier(suite, reste = {}) {
    this.passe = this.passe.concat([contenu(this.state)]).slice(-HISTORIQUE_MAX)
    this.futur = []
    this.setState({ ...suite, ...reste }, () => this.persist())
  }

  voyager(de_, vers) {
    if (!de_.length) return false
    vers.push(contenu(this.state))
    const etat = de_.pop()
    const { sel } = this.state
    const existe = sel && { person: etat.people, event: etat.events, place: etat.places }[sel.kind].some(x => x.id === sel.id)
    this.setState({ ...etat, sel: existe ? sel : null, message: null, edition: null }, () => this.persist())
    return true
  }
  annuler() { if (!this.voyager(this.passe, this.futur)) this.dire('Rien à annuler.') }
  retablir() { if (!this.voyager(this.futur, this.passe)) this.dire('Rien à rétablir.') }

  // Un échec s'affiche en haut du tableau : l'écran montre déjà la modification,
  // rien d'autre ne dirait qu'elle n'est pas sur le disque.
  persist() {
    db.saveSnapshot(this.state).then(
      () => { if (this.state.saveError) this.setState({ saveError: null }) },
      (err) => {
        console.error('[lignage] enregistrement impossible', err)
        this.setState({ saveError: String(err.message || err) })
      }
    )
  }

  // Corrige un champ d'une personne ou d'un lieu.
  corriger(kind, id, champ, valeur) {
    const v = valeur.trim()
    const cle = { person: 'people', event: 'events', place: 'places' }[kind]
    const x = this.state[cle].find(y => y.id === id)
    // Un nom vide laisserait une fiche introuvable : on renonce.
    if (!x || (champ === 'name' && !v) || v === (x[champ] || '')) return this.setState({ edition: null })
    this.modifier({ [cle]: this.state[cle].map(y => y.id === id ? { ...y, [champ]: v || null } : y) }, { edition: null })
  }

  // Place un lieu sur la carte. La région n'est proposée que si elle manque.
  situerLieu(id, { lat, lon, region, pays = null }) {
    const l = this.L(id)
    const muette = !l.region || l.region === 'à compléter'
    this.modifier({
      places: this.state.places.map(x => x.id === id ? { ...x, lat, lon, pays, region: muette && region ? region : x.region } : x)
    }, { pointage: null })
    this.dire(`${l.name} est sur la carte.`, true)
  }

  supprimerSelection() {
    const { sel } = this.state
    if (!sel) return
    if (sel.kind === 'person') {
      const p = this.P(sel.id)
      this.modifier(M.detachPerson(this.state, sel.id), { sel: null })
      this.dire(`${p.name} a quitté l’arbre.`, true)
    } else if (sel.kind === 'event') {
      const e = this.E(sel.id)
      this.modifier({ events: this.state.events.filter(x => x.id !== sel.id) }, { sel: null })
      this.dire(`« ${e.title} » est supprimé.`, true)
    } else {
      const l = this.L(sel.id)
      if (this.state.events.some(e => e.place === sel.id)) return this.dire('Des événements ont eu lieu ici : ce lieu ne peut pas être supprimé.')
      this.modifier({ places: this.state.places.filter(x => x.id !== sel.id) }, { sel: null })
      this.dire(`${l.name} est supprimé.`, true)
    }
  }

  // ---- brouillon ----

  ouvrirBrouillon(intention, nom) {
    const { sel } = this.state
    let b = B.preparer(this.state, intention, sel && sel.kind === 'person' ? sel.id : null)
    if (nom) b = { ...B.preparer(this.state, intention, null), focus: 'date', places: { ...b.places, enfant: B.personneNouvelle(nom), père: null, mère: null } }
    this.setState({ brouillon: b, calque: null, edition: null })
  }
  rouvrir(eventId) {
    this.setState({ brouillon: { ...B.brouillonDepuis(this.state, this.E(eventId)), focus: 'date' }, calque: null })
  }
  ecrireBrouillon(f) { this.setState(s => ({ brouillon: s.brouillon && f(s.brouillon) })) }

  enregistrerBrouillon() {
    const b = this.state.brouillon
    const o = B.obstacle(b)
    if (o) return this.dire(o)
    const p = b.places.enfant || b.places['défunt'] || b.places['époux']
    this.modifier(B.appliquer(contenu(this.state), b), { brouillon: null, sel: p ? { kind: 'person', id: p.id } : { kind: 'event', id: b.id } })
    this.dire(b.existe ? 'Événement mis à jour.' : `${B.titreAuto(b)} : c’est sur le tableau.`, true)
    setTimeout(() => this.surface() && this.surface().montrerSelection(), 0)
  }

  importSeed() {
    this.modifier({ people: seedPeople, events: seedEvents, places: seedPlaces })
    setTimeout(() => this.surface().toutVoir(), 0)
  }

  // ---- recherche ----

  resultats(q) {
    const t = q.trim()
    const norm = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const va = (...xs) => !t || norm(t).split(/\s+/).every(mot => xs.some(x => norm(x).includes(mot)))
    const S = this.state
    const out = []
    M.trierPersonnes(S.people, 'naissance', this.vitals()).forEach(p => {
      if (va(p.name, p.job)) out.push({ genre: 'Personnes', cle: p.id, texte: p.name, detail: life(this.dated(p)), couleur: this.disposition().familles.couleurDe[p.id], faire: () => this.choisir('person', p.id) })
    })
    if (t) {
      S.events.forEach(e => { if (va(e.title, e.type, (this.L(e.place) || {}).name)) out.push({ genre: 'Événements', cle: e.id, texte: e.title, detail: dateLongue(e.date), signe: e.type, faire: () => this.choisir('event', e.id) }) })
      S.places.forEach(l => { if (va(l.name, l.region)) out.push({ genre: 'Lieux', cle: l.id, texte: l.name, detail: `${S.events.filter(e => e.place === l.id).length} événements`, faire: () => this.choisir('place', l.id) }) })
      for (const [action, r] of Object.entries(RACCOURCIS)) {
        if (!['chercher', 'fermer', 'haut', 'bas', 'gauche', 'droite'].includes(action) && va(r.texte)) out.push({ genre: 'Commandes', cle: action, texte: r.texte, touche: r.affiche, faire: () => { this.setState({ calque: null }, () => this.faire(action)) } })
      }
      if (va('changer d’arbre')) out.push({ genre: 'Commandes', cle: 'arbres', texte: 'Changer d’arbre', faire: () => this.closeTree() })
      if (!S.people.some(p => norm(p.name) === norm(t))) out.push({ genre: 'Ajouter', cle: '+', texte: `Naissance ${de(t)}`, signe: 'naissance', faire: () => this.ouvrirBrouillon('naissance', t) })
    }
    return out
  }

  render() {
    const S = this.state
    if (S.loading) return <div class="app" data-tableau={S.theme} />
    if (!S.tree) return <Accueil app={this} />
    return (
      <div class="app" data-tableau={S.theme} data-frise={S.frise ? '1' : null} data-carte={S.carte ? '1' : null}>
        <Tableau app={this} ref={(t) => { this.tableau = t }} />
        {S.carte && <Carte app={this} ref={(c) => { this.carte = c }} />}
        <Entete app={this} />
        {S.sel && !S.brouillon && <Fiche app={this} key={S.sel.kind + S.sel.id} />}
        {S.brouillon ? <Composeur app={this} key={S.brouillon.id} /> : <Outils app={this} />}
        {S.frise && <Frise app={this} />}
        {S.message && (
          <div class="message" role="status">
            <span>{S.message.texte}</span>
            {S.message.annulable && <button class="lien" onClick={() => this.annuler()}>Annuler <kbd>⌘Z</kbd></button>}
          </div>
        )}
        {S.calque === 'recherche' && <Recherche app={this} />}
        {S.calque === 'aide' && <Aide app={this} />}
      </div>
    )
  }
}
