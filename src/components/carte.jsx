import { Vue, calme } from './vue.jsx'
import { Situer } from './situer.jsx'
import { cadrer, montrer } from '../camera.js'
import { projeter, situer, arc, debutArc, milieuArc, rangs, regrouper, placerEtiquettes, BORNES } from '../carte.js'
import { trajets, foyers, periode, chronique, avancement, vitesse, aSituer, estSitue } from '../migrations.js'
import { decouperNom } from '../familles.js'
import { tracer } from '../trait.js'
import { nomLieu, liste as enumerer } from '../util.js'

const RECENT = 6          // années pendant lesquelles on lit encore ce qui vient de se passer
const PROCHE = 18         // pixels en deçà desquels deux lieux n'en font qu'un

const n = (v) => Math.round(v * 10) / 10
const courbe = ({ a, b, c }) => `M${n(a.x)},${n(a.y)} Q${n(c.x)},${n(c.y)} ${n(b.x)},${n(b.y)}`
// Le fond ne change jamais : on ne le charge qu'une fois, à la première ouverture.
// Ses tracés sont en centièmes d'unité de la carte (cf. `outils/fond-carte.mjs`).
const CENTIEME = 0.01
let fond
const chargerFond = () => {
  fond = fond || import('../fond-carte.json').then(({ default: pays }) =>
    pays.map((q, id) => ({ id, nom: q.nom, contour: new Path2D(q.d), cadre: q.cadre.map(v => v * CENTIEME), x: q.x * CENTIEME, y: q.y * CENTIEME, large: q.large * CENTIEME }))
  ).catch(err => { fond = null; throw err })
  return fond
}

// La carte des migrations. Le fond (des milliers de points de côte) est peint sur
// un canevas, les trajets par-dessus en SVG. Déplacer ne redessine pas les
// trajets ; seuls un zoom ou une année qui passe le font.
export class Carte extends Vue {
  bornes = BORNES
  state = { an: null, joue: false, z: 1, pays: null, erreur: null }

  componentDidMount() {
    const p = this.periode()
    this.toutVoir(false)
    this.racine.addEventListener('wheel', this.onRoue, { passive: false })
    this._taille = new ResizeObserver(() => this.peindre())
    this._taille.observe(this.racine)
    chargerFond().then(pays => this.racine && this.setState({ pays }), (err) => this.setState({ erreur: String(err.message || err) }))
    if (!p) return
    // Le film ne se lance de lui-même qu'une fois, et pas si l'on vient pour
    // montrer un lieu ou suivre quelqu'un.
    const { app } = this.props
    const jouer = !app._carteVue && !calme() && !app.state.pointage && !app.state.sel
    app._carteVue = true
    this.setState({ an: jouer ? p[0] : p[1] }, () => { if (jouer) this.jouer() })
  }
  componentWillUnmount() { cancelAnimationFrame(this._cam); cancelAnimationFrame(this._film); this._taille.disconnect() }
  componentDidUpdate() {
    // Le fond ne dépend ni de l'année ni de la sélection.
    const cle = [this.props.app.state.theme, !!this.state.pays, this._habites]
    if (!this._peint || cle.some((c, i) => c !== this._peint[i])) { this._peint = cle; this.peindre() }
  }

  // Tout se recalcule quand les événements ou les lieux changent, pas à chaque image.
  donnees() {
    const etat = this.props.app.vu()
    if (this._etat !== etat) {
      this._etat = etat
      this._donnees = { trajets: trajets(etat), foyers: foyers(etat), periode: periode(etat), recit: chronique(etat), aSituer: aSituer(etat) }
      this._groupes = null
    }
    return this._donnees
  }
  periode() { return this.donnees().periode }

  groupes(z) {
    const d = this.donnees()
    if (!this._groupes || this._groupes.z !== z) {
      const liste = regrouper(d.foyers, PROCHE / z)
      const de = {}
      liste.forEach(g => g.foyers.forEach(f => { de[f.lieu.id] = g }))
      const visibles = d.trajets.filter(t => de[t.de.id] !== de[t.vers.id])
      const r = rangs(visibles.map(t => [de[t.de.id].id, de[t.vers.id].id]))
      this._groupes = { z, liste, voyages: visibles.map((t, i) => ({ t, arc: this.arc(de[t.de.id], de[t.vers.id], r[i], z) })) }
    }
    return this._groupes
  }
  arc(a, b, rang, z) { return arc({ x: a.x * z, y: a.y * z }, { x: b.x * z, y: b.y * z }, rang) }

  // ---- le temps ----

  basculerLecture() { this.state.joue ? this.arreter() : this.jouer() }
  arreter() { cancelAnimationFrame(this._film); this.setState({ joue: false }) }
  jouer() {
    const p = this.periode()
    if (!p) return
    cancelAnimationFrame(this._film)
    let an = this.state.an == null || this.state.an >= p[1] ? p[0] : this.state.an
    let avant = performance.now()
    this.setState({ joue: true, an })
    const image = (t) => {
      const { recit, trajets: ts, periode: q } = this.donnees()
      // Un onglet laissé de côté ne doit pas faire sauter vingt ans au retour.
      an = Math.min(q[1], an + vitesse(recit, ts, an) * Math.min(100, Math.max(0, t - avant)) / 1000)
      avant = t
      this.setState({ an, joue: an < q[1] })
      if (an < q[1]) this._film = requestAnimationFrame(image)
    }
    this._film = requestAnimationFrame(image)
  }
  allerA(an) { cancelAnimationFrame(this._film); this.setState({ an, joue: false }) }
  // D'un événement à l'autre.
  pas(sens) {
    const { recit, periode: p } = this.donnees()
    if (!p) return
    const an = this.state.an, e = 1e-6
    const suivant = sens > 0 ? recit.find(r => r.an > an + e) : [...recit].reverse().find(r => r.an < an - e)
    this.allerA(suivant ? suivant.an : sens > 0 ? p[1] : p[0])
  }

  // ---- caméra ----

  poser(cam) {
    const zoome = cam.z !== this.cam.z
    this.cam = cam
    if (!this.racine) return
    this.peindre()
    this.dessus.style.transform = `translate(${cam.x}px,${cam.y}px)`
    if (zoome || this.state.z !== cam.z) this.setState({ z: cam.z })
  }
  peindre() {
    const { x, y, z } = this.cam, c = this.fond, dpr = window.devicePixelRatio || 1
    const { width: w, height: h } = this.racine.getBoundingClientRect()
    const W = Math.round(w * dpr), H = Math.round(h * dpr)
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const g = c.getContext('2d'), couleur = getComputedStyle(this.racine)
    const encre = (nom) => couleur.getPropertyValue(nom)
    const [papier, filet, creux, neutre] = ['--papier', '--filet', '--creux', '--neutre'].map(encre)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, W, H)
    if (!this.state.pays) return
    const e = z * CENTIEME * dpr
    g.setTransform(e, 0, 0, e, x * dpr, y * dpr)
    g.lineJoin = 'round'
    const ici = new Set(((this._habites || {}).liste || []).map(q => q.id))
    const visibles = this.state.pays.filter(({ cadre: [x0, y0, x1, y1] }) => x1 * z + x > 0 && x0 * z + x < w && y1 * z + y > 0 && y0 * z + y < h)
    // Les pays de la famille en dernier : leur contour passe sur celui des voisins.
    for (const q of visibles.sort((a, b) => ici.has(a.id) - ici.has(b.id))) {
      g.fillStyle = ici.has(q.id) ? creux : papier
      g.strokeStyle = ici.has(q.id) ? neutre : filet
      g.lineWidth = (ici.has(q.id) ? 1.4 : 1.2) / (z * CENTIEME)
      g.fill(q.contour)
      g.stroke(q.contour)
    }
  }
  zone() {
    const S = this.props.app.state
    const { width, height } = this.racine.getBoundingClientRect()
    const droite = S.sel && !S.brouillon && width >= 760 ? 352 : 0
    const bas = S.brouillon ? 270 : 176
    return { x: 0, y: 64, w: width - droite, h: Math.max(140, height - 64 - bas) }
  }
  rect(lieux) {
    const ps = lieux.filter(estSitue).map(projeter)
    if (!ps.length) return null
    const x = Math.min(...ps.map(p => p.x)), y = Math.min(...ps.map(p => p.y))
    return { x, y, w: Math.max(...ps.map(p => p.x)) - x, h: Math.max(...ps.map(p => p.y)) - y }
  }
  lieuxDe(ids) {
    const s = new Set(ids)
    return this.donnees().foyers.filter(f => f.passages.some(p => s.has(p.personne))).map(f => f.lieu)
  }
  lieuxSelection() {
    const { sel, events, places } = this.props.app.state
    if (!sel) return []
    if (sel.kind === 'person') return this.lieuxDe([sel.id])
    const id = sel.kind === 'place' ? sel.id : (events.find(e => e.id === sel.id) || {}).place
    return places.filter(l => l.id === id)
  }
  cadrer(lieux, max) { const r = this.rect(lieux); if (r) this.voler(cadrer(r, this.zone(), { marge: 70, max, bornes: BORNES })) }
  toutVoir(anime = true) {
    const ls = this.donnees().foyers.map(f => f.lieu)
    // Rien à montrer encore : la Méditerranée et ses alentours.
    const r = this.rect(ls.length ? ls : [{ lat: 58, lon: -12 }, { lat: 30, lon: 32 }])
    this.voler(cadrer(r, this.zone(), { marge: 70, max: 12, bornes: BORNES }), anime)
  }
  voirFamille(ids) { this.cadrer(this.lieuxDe(ids), 14) }
  zoomerSelection() { const ls = this.lieuxSelection(); if (ls.length) this.cadrer(ls, 24); else this.toutVoir() }
  montrerSelection() {
    const ls = this.lieuxSelection(), r = this.rect(ls)
    if (!r) return
    const zone = this.zone()
    if (r.w * this.cam.z > zone.w - 140 || r.h * this.cam.z > zone.h - 140) return this.cadrer(ls, 14)
    const cible = montrer(this.cam, r, zone, 70)
    if (cible !== this.cam) this.voler(cible)
  }

  // ---- souris ----

  viser(kind, id, e) {
    if (this.props.app.state.pointage) return // le clic est pour la carte
    e.stopPropagation()
    if (this._aGlisse || this.props.app.state.brouillon) return
    this.props.app.choisir(kind, id, { cadrer: false })
  }
  viserGroupe(g, e) {
    if (g.foyers.length === 1) return this.viser('place', g.foyers[0].lieu.id, e)
    if (this.props.app.state.pointage) return
    e.stopPropagation()
    if (!this._aGlisse) this.cadrer(g.foyers.map(f => f.lieu), 40)
  }
  onClic = (e) => {
    const { app } = this.props, S = app.state
    if (this._aGlisse || S.brouillon) return
    if (S.pointage) {
      const r = this.racine.getBoundingClientRect()
      return app.situerLieu(S.pointage, situer((e.clientX - r.left - this.cam.x) / this.cam.z, (e.clientY - r.top - this.cam.y) / this.cam.z))
    }
    app.setState({ sel: null, calque: null, famille: null })
  }

  // ---- dessin ----

  trait(d, cle) {
    const k = cle + d
    if (!this._traits || this._traits.size > 500) this._traits = new Map()
    if (!this._traits.has(k)) this._traits.set(k, tracer(d, cle, { roughness: 0.9, bowing: 0.8, disableMultiStroke: true }))
    return this._traits.get(k)
  }

  render() {
    const { app } = this.props
    const S = app.state, { z, pays } = this.state
    const { foyers: tous, periode: p, recit, aSituer: perdus } = this.donnees()
    const an = p ? Math.min(p[1], Math.max(p[0], this.state.an ?? p[1])) : null
    const { familles: { couleurDe, liste } } = app.disposition()
    const { liste: groupes, voyages } = this.groupes(z)
    const encre = (id) => couleurDe[id] ? `var(--f${couleurDe[id]})` : 'var(--neutre)'
    const prenom = (id) => decouperNom((app.P(id) || {}).name).prenoms.split(' ')[0]

    const vifs = S.famille ? new Set((liste.find(f => f.cle === S.famille) || { membres: [] }).membres)
      : S.sel && S.sel.kind === 'person' ? new Set([S.sel.id]) : null
    const lieuVif = S.sel && S.sel.kind !== 'person' ? new Set(this.lieuxSelection().map(l => l.id)) : null

    const points = groupes.map(g => {
      const passages = g.foyers.flatMap(f => f.passages.map(q => ({ ...q, lieu: f.lieu }))).filter(q => q.depuis <= an)
      const eux = vifs ? passages.filter(q => vifs.has(q.personne)) : passages
      const efface = vifs ? !eux.length : lieuVif ? !g.foyers.some(f => lieuVif.has(f.lieu.id)) : false
      // Un groupe porte le nom du lieu qui compte : celui de la sélection, sinon
      // le plus habité à cette date.
      const compte = (f) => eux.filter(q => q.lieu === f.lieu).length + (lieuVif && lieuVif.has(f.lieu.id) ? 100 : 0)
      const chef = g.foyers.reduce((a, f) => compte(f) > compte(a) ? f : a)
      const nes = new Set(g.foyers.filter(f => f.depuis <= an).map(f => f.lieu.id)).size
      const annees = vifs && S.sel ? [...new Set(eux.map(q => Math.floor(q.depuis)))].join(', ') : ''
      const texte = passages.length && !efface ? nomLieu(chef.lieu) + (annees ? `, ${annees}` : nes > 1 ? ` +${nes - 1}` : '') : ''
      return {
        id: g.id, g, x: g.x * z, y: g.y * z, r: passages.length ? Math.min(17, 4 + 1.9 * Math.sqrt(passages.length)) : 0, texte, efface,
        vient: eux.some(q => an - q.depuis < 1.2), titre: g.foyers.map(f => nomLieu(f.lieu)).join(', ')
      }
    }).filter(q => q.r)
    // Ceux qui voyagent ensemble partagent une étiquette, placée avant les villes.
    const enRoute = new Map()
    for (const { t, arc: a } of voyages) {
      const k = avancement(t, an)
      if (!k || k === 1 || (vifs && !vifs.has(t.personne))) continue
      const cle = [t.de.id, t.vers.id, t.depuis, t.jusque].join()
      const v = enRoute.get(cle) || { id: cle, ...debutArc(a, k).b, r: 5, qui: [], encre: encre(t.personne) }
      v.qui.push(prenom(t.personne))
      enRoute.set(cle, v)
    }
    const voyageurs = [...enRoute.values()].map(v => ({ ...v, texte: enumerer(v.qui) }))
    const encres = Object.fromEntries(voyageurs.map(v => [v.id, v.encre]))
    const etiquettes = placerEtiquettes([...voyageurs, ...[...points].sort((a, b) => a.efface - b.efface || b.r - a.r)])

    const habites = pays && this.paysHabites(pays, tous)
    const dits = recit.filter(r => r.an <= an && an - r.an < RECENT && (!vifs || r.personnes.some(id => vifs.has(id)))).slice(-3).reverse()
    const cible = S.pointage && app.L(S.pointage)

    return (
      <div class="carte-monde" ref={(r) => { this.racine = r }} data-pointage={cible ? '1' : null}
        onPointerDown={this.onBas} onPointerMove={this.onDeplace} onPointerUp={this.onHaut} onPointerCancel={this.onHaut} onClick={this.onClic}>
        <canvas ref={(r) => { this.fond = r }} />
        <svg class="dessus" ref={(r) => { this.dessus = r }} width="1" height="1">
            {habites && habites.filter(h => h.large * z > 90).map(h => <text key={h.id} class="pays" x={h.x * z} y={h.y * z} text-anchor="middle">{h.nom}</text>)}
            {voyages.map(({ t, arc: a }) => {
              const k = avancement(t, an)
              if (!k) return null
              const vu = debutArc(a, k), m = milieuArc(a)
              const terne = vifs ? !vifs.has(t.personne) : lieuVif ? !lieuVif.has(t.de.id) && !lieuVif.has(t.vers.id) : false
              return (
                <g key={t.cle} class="trajet" style={`--encre:${encre(t.personne)}`} data-efface={terne ? '1' : null} data-route={k < 1 ? '1' : null}
                  onClick={(e) => this.viser('person', t.personne, e)}>
                  <title>{`${(app.P(t.personne) || {}).name}, de ${nomLieu(t.de)} à ${nomLieu(t.vers)}, entre ${Math.floor(t.depuis)} et ${Math.floor(t.jusque)}`}</title>
                  <path class="prise" d={courbe(a)} />
                  <path class="feutre" d={this.trait(courbe(vu), t.cle)} />
                  {k === 1
                    ? <path class="feutre" d="M-5,-5.500 L4,0 L-5,5.500" transform={`translate(${n(m.x)},${n(m.y)}) rotate(${n(m.angle)})`} />
                    : <circle cx={n(vu.b.x)} cy={n(vu.b.y)} r="4.500" />}
                </g>
              )
            })}
            {points.map(q => (
              <g key={q.id} class="foyer" data-efface={q.efface ? '1' : null} transform={`translate(${n(q.x)},${n(q.y)})`} onClick={(e) => this.viserGroupe(q.g, e)}>
                <title>{q.titre}</title>
                {q.vient && <circle class="onde" r={q.r} />}
                <circle class="point" r={n(q.r)} />
              </g>
            ))}
            {etiquettes.map(e => <text key={e.id} class={encres[e.id] ? 'voyageur' : 'ville'} style={encres[e.id] ? `--encre:${encres[e.id]}` : null} x={n(e.x)} y={n(e.y)} dy=".34em" text-anchor={e.ancre}>{e.texte}</text>)}
        </svg>

        {p && !cible && (
          <div class="recit-carte" aria-live="off">
            <b>{Math.floor(an)}</b>
            {dits.map((r, i) => <p key={r.texte + r.an} data-rang={i}>{r.texte}</p>)}
          </div>
        )}
        {cible && <div class="recit-carte"><p>Clique à l’endroit où se trouve {nomLieu(cible)}.</p><button class="lien" onClick={(e) => { e.stopPropagation(); app.setState({ pointage: null }) }}>Renoncer <kbd>Échap</kbd></button></div>}
        {!p && !cible && (
          <div class="vide">
            <p class="main">La carte attend des lieux.</p>
            <p>Dès qu’une naissance ou un décès a une date et un lieu placé, la famille apparaît ici.</p>
          </div>
        )}
        {this.state.erreur && <p class="recit-carte avis erreur">Fond de carte indisponible : {this.state.erreur}. As-tu lancé « pnpm install » ?</p>}

        <div class="hors-carte" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          {perdus.length > 0 && !S.sel && !cible && !S.brouillon && (
            <details class="feuille a-situer">
              <summary>{perdus.length} lieu{perdus.length > 1 ? 'x' : ''} à placer</summary>
              {perdus.map(l => <Situer key={l.id} app={app} lieu={l} />)}
            </details>
          )}
          {p && !S.brouillon && (
            <div class="temps">
              <button onClick={() => this.basculerLecture()} aria-label={this.state.joue ? 'Pause' : 'Lecture'} title={this.state.joue ? 'Pause (Espace)' : 'Lecture (Espace)'}>
                <svg class="signe" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                  <path d={this.state.joue ? 'M8.300 5.200c.2 4.600-.1 9 .1 13.600M15.700 5.100c-.1 4.600.2 9.100 0 13.700' : 'M7.600 4.800c4 2.300 7.700 4.600 11.500 7.200-3.800 2.500-7.500 4.900-11.400 7.100-.2-4.800.1-9.500-.1-14.300'} />
                </svg>
              </button>
              <div class="regle">
                {recit.map((r, i) => <i key={i} style={`--p:${(r.an - p[0]) / (p[1] - p[0])}`} />)}
                <input type="range" min={p[0]} max={p[1]} step="0.1" value={an} aria-label="Année" aria-valuetext={String(Math.floor(an))} onInput={(e) => this.allerA(+e.target.value)} />
                <span>{p[0] + 1}</span><span>{p[1] - 1}</span>
              </div>
            </div>
          )}
          <div class="zoom">
            <button onClick={() => app.faire('dezoomer')} aria-label="Dézoomer">−</button>
            <button class="echelle" onClick={() => app.faire('tout')} title="Voir tous les lieux (1)">Tout</button>
            <button onClick={() => app.faire('zoomer')} aria-label="Zoomer">+</button>
          </div>
        </div>
      </div>
    )
  }

  // Les pays où la famille a vécu ressortent, avec leur nom.
  paysHabites(pays, tous) {
    if (this._habites && this._habites.tous === tous) return this._habites.liste
    const g = document.createElement('canvas').getContext('2d'), points = tous.map(f => projeter(f.lieu))
    const liste = pays.filter(({ contour, cadre: [x0, y0, x1, y1] }) => points.some(p =>
      p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && g.isPointInPath(contour, p.x / CENTIEME, p.y / CENTIEME)))
    this._habites = { tous, liste }
    return liste
  }
}
