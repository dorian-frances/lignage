import { Component } from 'preact'
import * as db from './db.js'
import { seedPeople, seedEvents, seedPlaces } from './seed.js'
import { EVENT_TYPES, fmt, life, slug, linkingRoles, eventLinks } from './util.js'
import * as M from './model.js'
import { Header } from './components/header.jsx'
import { Sidebar } from './components/sidebar.jsx'
import { PersonView } from './components/person.jsx'
import { EventView } from './components/event.jsx'
import { PlaceView } from './components/place.jsx'
import { TreeView } from './components/treeview.jsx'
import { CoherenceView } from './components/coherence.jsx'
import { FriseView } from './components/frise.jsx'
import { TreePicker } from './components/trees.jsx'
import { Palette } from './components/palette.jsx'
import { EventPanel } from './components/panel.jsx'
import { PartagePanel } from './components/partage.jsx'
import { Login } from './components/login.jsx'
import { Cursor } from './ui/atoms.jsx'

export class App extends Component {
  constructor() {
    super()
    this.state = {
      loading: true, session: null,
      theme: localStorage.getItem('lignage-theme') || 'dark',
      trees: [], tree: null, membres: [], membresArbre: [], partageOpen: false, partageErreur: null,
      view: 'dossier', sel: { kind: 'person', id: null },
      query: '', tri: localStorage.getItem('lignage-tri') || 'naissance',
      profondeur: +(localStorage.getItem('lignage-profondeur') || 1),
      modeArbre: localStorage.getItem('lignage-mode-arbre') || 'hierarchie',
      paletteOpen: false, pq: '', pIdx: 0,
      panelOpen: false, draft: null, hover: null,
      editing: null, editVal: '', confirmDel: null,
      roleOpen: null, roleQ: '',
      people: [], events: [], places: []
    }
  }

  async componentDidMount() {
    window.addEventListener('keydown', this.onKey)
    if (db.mode !== 'supabase') return this.initTrees()

    // getSession() attend la fin de l'initialisation, y compris la lecture du
    // jeton laissé dans l'URL au retour de Google.
    const session = await db.getSession()
    this.userId = session?.user?.id || null
    // onAuthChange rejoue la session courante dès l'abonnement : on ne réagit
    // qu'à un vrai changement de compte, sinon l'arbre serait chargé deux fois.
    db.onAuthChange((s) => {
      const uid = s?.user?.id || null
      if (uid === this.userId) return
      this.userId = uid
      this.setState({ session: s })
      if (s) this.initTrees()
      else this.setState({ tree: null, trees: [], people: [], events: [], places: [], loading: false })
    })
    this.setState({ session })
    if (session) this.initTrees()
    else this.setState({ loading: false })
  }

  componentWillUnmount() { window.removeEventListener('keydown', this.onKey) }

  // ---- arbres ----

  async initTrees() {
    try {
      const { trees, membres } = await db.listTrees()
      this.setState({ membres, loadError: null })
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
    this.setState({ tree, trees: trees || this.state.trees, loading: true })
    try {
      const { people, events, places } = await db.loadAll()
      const sel = { kind: 'person', id: (people[0] || {}).id }
      this.setState({ people, events, places, sel, view: 'dossier', loading: false, loadError: null })
    } catch (err) {
      console.error('[lignage] chargement impossible', err)
      this.setState({ loading: false, loadError: String(err.message || err) })
    }
  }

  closeTree() {
    db.forgetLastTree()
    db.setTree(null)
    this.setState({ tree: null, people: [], events: [], places: [], paletteOpen: false, panelOpen: false, confirmDel: null })
  }

  async createTree(name) {
    const tree = await db.createTree({ id: slug(name), name: name.trim() })
    this.openTree(tree, this.state.trees.concat([tree]))
  }

  // ---- droits ----
  // L'interface masque ce qui est interdit ; c'est la RLS qui l'empêche
  // réellement (cf. supabase/schema.sql).
  role(tree = this.state.tree) {
    return M.roleSurArbre(tree, this.state.membres, this.state.session?.user)
  }
  peutEditer() { return M.peutEditer(this.role()) }
  peutPartager() { return M.peutPartager(this.role()) }

  async chargerMembres() {
    if (!this.state.tree) return
    try {
      this.setState({ membresArbre: await db.listMembers(this.state.tree.id) })
    } catch (err) {
      this.setState({ partageErreur: String(err.message || err) })
    }
  }

  async partager(email, role) {
    try {
      await db.shareTree(this.state.tree.id, email, role)
      this.setState({ partageErreur: null })
      await this.chargerMembres()
    } catch (err) {
      this.setState({ partageErreur: String(err.message || err) })
    }
  }

  async retirerPartage(email) {
    try {
      await db.unshareTree(this.state.tree.id, email)
      await this.chargerMembres()
    } catch (err) {
      this.setState({ partageErreur: String(err.message || err) })
    }
  }

  async deleteTree(id) {
    await db.deleteTree(id)
    if (db.getLastTree() === id) db.forgetLastTree()
    this.setState(s => ({ trees: s.trees.filter(t => t.id !== id) }))
  }

  // ---- clavier ----

  onKey = (e) => {
    if (!this.state.tree) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      this.setState(s => ({ paletteOpen: !s.paletteOpen, pq: '', pIdx: 0 }))
      return
    }
    if (e.key === 'Escape') {
      this.setState({ paletteOpen: false, panelOpen: false, partageOpen: false, editing: null, confirmDel: null })
      return
    }
    if (this.state.paletteOpen) {
      const n = this.results(this.state.pq).length
      if (e.key === 'ArrowDown') { e.preventDefault(); this.setState(s => ({ pIdx: (s.pIdx + 1) % Math.max(n, 1) })) }
      if (e.key === 'ArrowUp') { e.preventDefault(); this.setState(s => ({ pIdx: (s.pIdx - 1 + n) % Math.max(n, 1) })) }
      if (e.key === 'Enter') { const r = this.results(this.state.pq)[this.state.pIdx]; if (r) this.run(r) }
    }
  }

  // ---- accès aux données ----

  P(id) { return this.state.people.find(p => p.id === id) }
  L(id) { return this.state.places.find(p => p.id === id) }

  // L'index des dates est recalculé quand le tableau d'événements change
  // (setState en produit toujours un nouveau).
  vitals() {
    if (this._vitalsFor !== this.state.events) {
      this._vitals = M.vitalsIndex(this.state.events)
      this._vitalsFor = this.state.events
    }
    return this._vitals
  }
  dated(p) { return M.datedPerson(p, this.vitals()) }

  // Recalculé seulement quand personnes ou événements changent : le contrôle
  // parcourt tout l'arbre, il n'a pas à tourner à chaque frappe.
  anomalies() {
    const { people, events } = this.state
    if (this._anoP !== people || this._anoE !== events) {
      this._ano = M.anomalies(this.state, { eventLinks })
      this._anoP = people
      this._anoE = events
    }
    return this._ano
  }
  anomaliesDe(id) { return this.anomalies().filter(a => a.personId === id || a.eventId === id) }

  trierPersonnes(people) { return M.trierPersonnes(people, this.state.tri, this.vitals()) }
  setTri(tri) { localStorage.setItem('lignage-tri', tri); this.setState({ tri }) }
  setProfondeur(d) { localStorage.setItem('lignage-profondeur', d); this.setState({ profondeur: d }) }
  setModeArbre(m) { localStorage.setItem('lignage-mode-arbre', m); this.setState({ modeArbre: m, hover: null }) }

  evOf(id) { return M.eventsOf(this.state, id) }
  roleIn(e, id) { const f = e.parts.find(x => x[0] === id); return f ? f[1] : '' }
  parents(id) { return M.parentsOf(this.state, id) }
  children(id) { return M.childrenOf(this.state, id) }
  partners(id) { return M.partnersOf(this.state, id) }
  completude(p) { return M.completude(this.state, p, this.vitals()) }
  siblings(id) { return M.siblingsOf(this.state, id) }
  names(ids) { return ids.length ? ids.map(i => (this.P(i) || {}).name).join(', ') : '—' }

  // ---- navigation ----

  select(kind, id) { this.setState({ sel: { kind, id }, view: 'dossier', paletteOpen: false, editing: null }) }
  toggleTheme() {
    this.setState(s => {
      const theme = s.theme === 'dark' ? 'light' : 'dark'
      localStorage.setItem('lignage-theme', theme)
      return { theme }
    })
  }

  // ---- palette ----

  results(q) {
    const out = []
    const cmds = [
      { kind: 'commande', label: 'basculer le thème', act: () => { this.toggleTheme(); this.setState({ paletteOpen: false }) } },
      { kind: 'commande', label: "ouvrir l'arbre", act: () => this.setState({ view: 'tree', paletteOpen: false }) },
      { kind: 'commande', label: 'contrôler la cohérence', act: () => this.setState({ view: 'coherence', paletteOpen: false }) },
      { kind: 'commande', label: 'ouvrir la frise', act: () => this.setState({ view: 'frise', paletteOpen: false }) },
      ...(this.peutEditer() ? [{ kind: 'commande', label: 'nouvel événement', act: () => this.openDraft() }] : []),
      ...(this.peutPartager() && db.mode === 'supabase'
        ? [{ kind: 'commande', label: 'partager cet arbre', act: () => { this.setState({ partageOpen: true, paletteOpen: false }); this.chargerMembres() } }]
        : []),
      { kind: 'commande', label: "changer d'arbre", act: () => this.closeTree() }
    ]
    const m = (t) => !q || (t || '').toLowerCase().includes(q.toLowerCase())
    this.state.people.forEach(p => { if (m(p.name)) out.push({ kind: 'personne', label: p.name, sub: life(this.dated(p)), act: () => this.select('person', p.id) }) })
    this.state.events.forEach(e => { if (m(e.title) || m(e.type)) out.push({ kind: 'événement', label: e.title, sub: fmt(e.date), act: () => this.select('event', e.id) }) })
    this.state.places.forEach(p => { if (m(p.name)) out.push({ kind: 'lieu', label: p.name, sub: p.region, act: () => this.select('place', p.id) }) })
    cmds.forEach(c => { if (m(c.label)) out.push({ kind: c.kind, label: c.label, sub: '↵', act: c.act }) })
    const qq = (q || '').trim()
    if (qq && this.peutEditer() && !this.state.people.some(p => p.name.toLowerCase() === qq.toLowerCase())) {
      out.push({ kind: 'créer', label: 'créer la personne « ' + qq + ' »', sub: 'nouvelle fiche', act: () => { const id = this.createPerson(qq); this.select('person', id) } })
    }
    return out.slice(0, 40)
  }
  run(r) { r.act() }

  // ---- mutations (optimistes : état local d'abord, persistance ensuite) ----

  persistLocal() { db.saveSnapshot(this.state) }

  createPerson(name) {
    const p = { id: slug(name), name: name.trim(), sex: null, birth: null, bp: null, death: null, dp: null, job: null }
    this.setState(s => ({ people: s.people.concat([p]) }), () => this.persistLocal())
    db.upsertPerson(p)
    return p.id
  }
  createPlace(name) {
    const pl = { id: slug(name), name: name.trim(), region: 'à compléter' }
    this.setState(s => ({ places: s.places.concat([pl]) }), () => this.persistLocal())
    db.upsertPlace(pl)
    return pl.id
  }
  // `slot` identifie l'endroit édité (le titre et la ligne « nom complet »
  // modifient le même champ depuis deux endroits distincts).
  startEdit(slot, value) { this.setState({ editing: slot, editVal: value || '' }) }
  cancelEdit() { this.setState({ editing: null, editVal: '' }) }

  commitEdit(id, field) {
    // Déjà annulé (échap) ou déjà validé : rien à faire.
    if (!this.state.editing) return
    const value = this.state.editVal.trim()
    // Un nom vide laisserait une fiche sans identité et introuvable : on annule.
    if (field === 'name' && !value) return this.cancelEdit()
    this.setState(s => ({
      editing: null, editVal: '',
      people: s.people.map(x => x.id === id ? { ...x, [field]: value } : x)
    }), () => {
      this.persistLocal()
      db.upsertPerson(this.P(id))
    })
  }
  delEvent(id) {
    this.setState(s => ({ events: s.events.filter(e => e.id !== id) }), () => this.persistLocal())
    db.deleteEventRemote(id)
  }
  delPerson(id) {
    this.setState(s => {
      const { people, events } = M.detachPerson(s, id)
      const sel = s.sel.kind === 'person' && s.sel.id === id
        ? { kind: 'person', id: (people[0] || {}).id }
        : s.sel
      return { people, events, sel, confirmDel: null }
    }, () => this.persistLocal())
    db.deletePersonRemote(id)
  }

  // ---- brouillon d'événement ----

  // Sans `eventId`, on ouvre un brouillon vierge ; avec, on rouvre l'événement
  // existant pour le corriger (le lieu circule sous forme de nom, comme dans
  // le champ de saisie — la conversion en identifiant se fait à l'engistrement).
  openDraft(eventId) {
    const ev = eventId ? this.state.events.find(e => e.id === eventId) : null
    const draft = ev
      ? {
        id: ev.id, type: ev.type, date: ev.date || '',
        place: (this.L(ev.place) || {}).name || '',
        title: ev.title || '', note: ev.note || '', source: ev.source,
        pq: '', parts: ev.parts.map(p => [p[0], p[1]])
      }
      : {
        id: null, type: '', date: '', place: '', title: '', note: '', source: null, pq: '',
        parts: this.state.sel.kind === 'person' && this.state.sel.id ? [[this.state.sel.id, 'sujet']] : []
      }
    this.setState({ panelOpen: true, paletteOpen: false, draft })
  }
  setDraft(k, v) { this.setState(s => ({ draft: { ...s.draft, [k]: v } })) }

  // Attribue le premier rôle « utile » encore libre pour le type courant
  // (naissance → enfant, puis père, puis mère), au lieu d'un « sujet » qui ne
  // relierait rien.
  addDraftPart(id) {
    this.setState(s => {
      const taken = new Set(s.draft.parts.map(p => p[1]))
      const free = linkingRoles(s.draft.type).find(r => !taken.has(r))
      return { draft: { ...s.draft, parts: s.draft.parts.concat([[id, free || 'témoin']]), pq: '' } }
    })
  }

  // Changer de type change le vocabulaire des rôles : on ne réattribue que
  // ceux qui n'ont plus de sens, pour ne pas écraser un choix délibéré.
  setDraftType(type) {
    this.setState(s => {
      const valid = linkingRoles(type)
      const taken = new Set(s.draft.parts.map(p => p[1]).filter(r => valid.includes(r)))
      const parts = s.draft.parts.map(([id, role]) => {
        if (valid.includes(role)) return [id, role]
        const free = valid.find(r => !taken.has(r))
        if (free) taken.add(free)
        return [id, free || 'témoin']
      })
      return { draft: { ...s.draft, type, parts } }
    })
  }
  saveDraft() {
    const d = this.state.draft
    if (!d || !d.parts.length) return
    const t = (d.type || '').trim().toLowerCase()
    if (EVENT_TYPES.indexOf(t) < 0) return
    let pl = this.state.places.find(p => p.name.toLowerCase() === (d.place || '').toLowerCase())
    if (!pl && d.place && d.place.trim()) pl = { id: this.createPlace(d.place) }
    const ev = {
      id: d.id || ('u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      type: t, date: d.date || '', place: pl ? pl.id : null,
      parts: d.parts, title: d.title || t, note: d.note, source: d.source || 'saisie manuelle'
    }
    this.setState(s => ({ events: M.upsertEvent(s.events, ev), panelOpen: false, draft: null }), () => this.persistLocal())
    if (d.id) db.updateEvent(ev)
    else db.insertEvent(ev)
  }

  importSeed() {
    this.setState({ people: seedPeople, events: seedEvents, places: seedPlaces, sel: { kind: 'person', id: seedPeople[0].id } }, () => this.persistLocal())
    db.seedRemote()
  }

  render() {
    const S = this.state
    if (S.loading) {
      return (
        <div data-theme={S.theme} style="min-height:100vh;background:var(--bg);color:var(--sub);font-family:'JetBrains Mono',monospace;font-size:13px;display:flex;align-items:center;justify-content:center">
          <span>chargement<Cursor /></span>
        </div>
      )
    }
    if (db.mode === 'supabase' && !S.session) return <Login app={this} />
    if (!S.tree) return <TreePicker app={this} />

    const view = S.view === 'coherence' ? <CoherenceView app={this} />
      : S.view === 'frise' ? <FriseView app={this} />
      : S.view === 'tree' ? <TreeView app={this} />
      : S.sel.kind === 'event' ? <EventView app={this} />
      : S.sel.kind === 'place' ? <PlaceView app={this} />
      : <PersonView app={this} />

    return (
      <div data-theme={S.theme} style="min-height:100vh;background:var(--bg);color:var(--text);font-family:'JetBrains Mono','SFMono-Regular',monospace;font-size:13px;line-height:1.5;display:grid;grid-template-rows:auto 1fr">
        <Header app={this} />
        <div style="display:grid;grid-template-columns:250px 1fr;height:calc(100vh - 52px);overflow:hidden">
          <Sidebar app={this} />
          <main style="overflow-y:auto">
            {S.loadError
              ? <div style="padding:26px 32px;color:var(--err);font-size:12px">erreur de chargement · {S.loadError}</div>
              : view}
          </main>
        </div>
        {S.paletteOpen && <Palette app={this} />}
        {S.panelOpen && S.draft && <EventPanel app={this} />}
        {S.partageOpen && <PartagePanel app={this} />}
      </div>
    )
  }
}
