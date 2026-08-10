import { Component } from 'preact'
import * as db from './db.js'
import { seedPeople, seedEvents, seedPlaces } from './seed.js'
import { Header } from './components/header.jsx'
import { Sidebar } from './components/sidebar.jsx'
import { PersonView } from './components/person.jsx'
import { EventView } from './components/event.jsx'
import { PlaceView } from './components/place.jsx'
import { TreeView } from './components/treeview.jsx'
import { Palette } from './components/palette.jsx'
import { EventPanel } from './components/panel.jsx'
import { Login } from './components/login.jsx'

export const EVENT_TYPES = ['naissance', 'mariage', 'décès']
export const ROLES = ['sujet', 'enfant', 'père', 'mère', 'époux', 'épouse', 'témoin']

// Callback-ref utilitaire : focus au montage (autofocus fiable en rendu dynamique).
export const focusRef = (el) => { if (el && !el.__focused) { el.__focused = true; el.focus() } }

export class App extends Component {
  constructor() {
    super()
    this.state = {
      loading: true, session: null,
      theme: localStorage.getItem('lignage-theme') || 'dark',
      view: 'dossier', sel: { kind: 'person', id: null },
      query: '', paletteOpen: false, pq: '', pIdx: 0,
      panelOpen: false, draft: null, hover: null,
      editing: null, editVal: '', confirmDel: null,
      roleOpen: null, roleQ: '',
      people: [], events: [], places: []
    }
  }

  async componentDidMount() {
    window.addEventListener('keydown', this.onKey)
    if (db.mode === 'supabase') {
      const session = await db.getSession()
      db.onAuthChange((s) => {
        const hadSession = !!this.state.session
        this.setState({ session: s })
        if (s && !hadSession) this.loadData()
      })
      this.setState({ session })
      if (session) await this.loadData()
      else this.setState({ loading: false })
    } else {
      await this.loadData()
    }
  }

  componentWillUnmount() { window.removeEventListener('keydown', this.onKey) }

  async loadData() {
    try {
      const { people, events, places } = await db.loadAll()
      const sel = people.length ? { kind: 'person', id: people[0].id } : { kind: 'person', id: null }
      this.setState({ people, events, places, sel, loading: false })
    } catch (err) {
      console.error('[lignage] chargement impossible', err)
      this.setState({ loading: false, loadError: String(err.message || err) })
    }
  }

  onKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      this.setState(s => ({ paletteOpen: !s.paletteOpen, pq: '', pIdx: 0 }))
      return
    }
    if (e.key === 'Escape') {
      this.setState({ paletteOpen: false, panelOpen: false, editing: null, confirmDel: null })
      return
    }
    if (this.state.paletteOpen) {
      const n = this.results(this.state.pq).length
      if (e.key === 'ArrowDown') { e.preventDefault(); this.setState(s => ({ pIdx: (s.pIdx + 1) % Math.max(n, 1) })) }
      if (e.key === 'ArrowUp') { e.preventDefault(); this.setState(s => ({ pIdx: (s.pIdx - 1 + n) % Math.max(n, 1) })) }
      if (e.key === 'Enter') { const r = this.results(this.state.pq)[this.state.pIdx]; if (r) this.run(r) }
    }
  }

  // ---- accès / formatage ----
  P(id) { return this.state.people.find(p => p.id === id) }
  L(id) { return this.state.places.find(p => p.id === id) }
  ini(n) { return n ? n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '' }
  fmt(d) { return d ? d.split('-').join('.') : '—' }
  yr(d) { return d ? d.slice(0, 4) : '' }
  life(p) { return p.birth ? this.yr(p.birth) + '–' + (p.death ? this.yr(p.death) : '') : '—' }
  age(p) {
    if (!p.birth) return '—'
    const e = p.death ? +this.yr(p.death) : new Date().getFullYear()
    return (e - +this.yr(p.birth)) + ' ans' + (p.death ? ' (au décès)' : '')
  }
  evOf(id) { return this.state.events.filter(e => e.parts.some(x => x[0] === id)).sort((a, b) => a.date < b.date ? -1 : 1) }
  roleIn(e, id) { const f = e.parts.find(x => x[0] === id); return f ? f[1] : '' }
  parents(id) {
    const e = this.state.events.find(x => x.type === 'naissance' && x.parts.some(p => p[0] === id && p[1] === 'enfant'))
    return e ? e.parts.filter(p => p[1] === 'père' || p[1] === 'mère').map(p => p[0]) : []
  }
  children(id) {
    return this.state.events
      .filter(e => e.type === 'naissance' && e.parts.some(p => p[0] === id && (p[1] === 'père' || p[1] === 'mère')))
      .map(e => (e.parts.find(p => p[1] === 'enfant') || [])[0]).filter(Boolean)
  }
  spouses(id) {
    const out = []
    this.state.events.filter(e => e.type === 'mariage').forEach(e => {
      const me = e.parts.find(p => p[0] === id && (p[1] === 'époux' || p[1] === 'épouse'))
      if (me) e.parts.forEach(p => { if (p[0] !== id && (p[1] === 'époux' || p[1] === 'épouse')) out.push(p[0]) })
    })
    return out
  }
  siblings(id) {
    const ps = this.parents(id)
    if (!ps.length) return []
    const s = new Set()
    ps.forEach(p => this.children(p).forEach(c => { if (c !== id) s.add(c) }))
    return [...s]
  }
  names(ids) { return ids.length ? ids.map(i => (this.P(i) || {}).name).join(', ') : '—' }
  hl(text, q) {
    if (!q) return { a: text, b: '', c: '' }
    const i = (text || '').toLowerCase().indexOf(q.toLowerCase())
    if (i < 0) return { a: text, b: '', c: '' }
    return { a: text.slice(0, i), b: text.slice(i, i + q.length), c: text.slice(i + q.length) }
  }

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
      { kind: 'commande', label: 'nouvel événement', act: () => this.openDraft() }
    ]
    const m = (t) => !q || (t || '').toLowerCase().includes(q.toLowerCase())
    this.state.people.forEach(p => { if (m(p.name)) out.push({ kind: 'personne', label: p.name, sub: this.life(p), act: () => this.select('person', p.id) }) })
    this.state.events.forEach(e => { if (m(e.title) || m(e.type)) out.push({ kind: 'événement', label: e.title, sub: this.fmt(e.date), act: () => this.select('event', e.id) }) })
    this.state.places.forEach(p => { if (m(p.name)) out.push({ kind: 'lieu', label: p.name, sub: p.region, act: () => this.select('place', p.id) }) })
    cmds.forEach(c => { if (m(c.label)) out.push({ kind: c.kind, label: c.label, sub: '↵', act: c.act }) })
    const qq = (q || '').trim()
    if (qq && !this.state.people.some(p => p.name.toLowerCase() === qq.toLowerCase())) {
      out.push({ kind: 'créer', label: 'créer la personne « ' + qq + ' »', sub: 'nouvelle fiche', act: () => { const id = this.createPerson(qq); this.select('person', id) } })
    }
    return out.slice(0, 40)
  }
  run(r) { r.act() }

  // ---- mutations (optimistes : état local d'abord, persistance ensuite) ----
  persistLocal() { db.saveSnapshot(this.state) }
  slug(n) { return n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').slice(0, 12) + '_' + Math.random().toString(36).slice(2, 7) }

  createPerson(name) {
    const p = { id: this.slug(name), name: name.trim(), sex: null, birth: null, bp: null, death: null, dp: null, job: null }
    this.setState(s => ({ people: s.people.concat([p]) }), () => this.persistLocal())
    db.upsertPerson(p)
    return p.id
  }
  createPlace(name) {
    const pl = { id: this.slug(name), name: name.trim(), region: 'à compléter' }
    this.setState(s => ({ places: s.places.concat([pl]) }), () => this.persistLocal())
    db.upsertPlace(pl)
    return pl.id
  }
  updatePersonField(id, key, value) {
    this.setState(s => ({
      editing: null,
      people: s.people.map(x => x.id === id ? { ...x, [key]: value } : x)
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
      const events = s.events
        .map(e => ({ ...e, parts: e.parts.filter(x => x[0] !== id) }))
        .filter(e => e.parts.length)
      const people = s.people.filter(p => p.id !== id)
      const sel = s.sel.kind === 'person' && s.sel.id === id
        ? { kind: 'person', id: (people[0] || {}).id }
        : s.sel
      return { people, events, sel, confirmDel: null }
    }, () => this.persistLocal())
    db.deletePersonRemote(id)
  }

  // ---- brouillon d'événement ----
  openDraft() {
    const cur = this.state.sel.kind === 'person' && this.state.sel.id ? [[this.state.sel.id, 'sujet']] : []
    this.setState({ panelOpen: true, paletteOpen: false, draft: { type: '', date: '', place: '', title: '', note: '', pq: '', parts: cur } })
  }
  setDraft(k, v) { this.setState(s => ({ draft: { ...s.draft, [k]: v } })) }
  saveDraft() {
    const d = this.state.draft
    if (!d || !d.parts.length) return
    const t = (d.type || '').trim().toLowerCase()
    if (EVENT_TYPES.indexOf(t) < 0) return
    let pl = this.state.places.find(p => p.name.toLowerCase() === (d.place || '').toLowerCase())
    if (!pl && d.place && d.place.trim()) pl = { id: this.createPlace(d.place) }
    const ev = {
      id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: t, date: d.date || '', place: pl ? pl.id : null,
      parts: d.parts, title: d.title || t, note: d.note, source: 'saisie manuelle'
    }
    this.setState(s => ({ events: s.events.concat([ev]), panelOpen: false, draft: null }), () => this.persistLocal())
    db.insertEvent(ev)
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
          <span>chargement<span style="color:var(--main);animation:blink 1.1s steps(1) infinite">_</span></span>
        </div>
      )
    }
    if (db.mode === 'supabase' && !S.session) return <Login app={this} />

    const view = S.view === 'tree' ? <TreeView app={this} />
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
      </div>
    )
  }
}
