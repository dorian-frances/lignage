import { NODE_W, NODE_H, ROW_H, touche, emprise, relatif } from '../tree.js'
import { parentsOf, childrenOf, partnersOf, siblingsOf, completude, doutesDe } from '../model.js'
import { decouperNom, NB_COULEURS } from '../familles.js'
import { cadrer, montrer } from '../camera.js'
import { tracer, cheminUnion, cheminDescente, boucle, contourFantome } from '../trait.js'
import { yr } from '../util.js'
import { Signe, ANNEAUX } from './signes.jsx'
import { Component } from 'preact'
import { Vue, DUREE, calme, adoucir } from './vue.jsx'

const LISIBLE = 0.3      // en deçà, même les prénoms ne se lisent plus
const RECENTES = 4
const LOINTAIN = 0.28     // sous cette échelle, le tableau se peint sur un canevas
const MARGE = 0.4         // part d'écran dessinée d'avance de chaque côté
const LOIN = 0.62        // sous cette échelle, les cartes ne montrent que le prénom

// Le tableau blanc. La caméra vit hors de l'état Preact : déplacer ou zoomer ne
// modifie que deux styles, sans redessiner les cartes.
export class Tableau extends Vue {
  _cible = this.props.app.disposition().pos
  state = { pos: this._cible, loin: false, fenetre: null }

  componentDidMount() {
    this._taille = new ResizeObserver(() => { this._ecran = null; this.poser(this.cam) })
    this._taille.observe(this.racine)
    this.accueillir()
    this.racine.addEventListener('wheel', this.onRoue, { passive: false })
  }
  componentWillUnmount() { cancelAnimationFrame(this._cam); cancelAnimationFrame(this._pos); clearTimeout(this._repos); this._taille.disconnect() }

  // Taper dans une fiche, ouvrir l'aide ou l'accueil de la carte ne concerne pas
  // le tableau : il ne se redessine que si ce qu'il montre a changé.
  shouldComponentUpdate(_, etat) {
    const { app } = this.props, { sel, famille, brouillon, events, places, people, theme } = app.state
    const cle = [sel, famille, !!brouillon, app.vu(), people, events, places, theme, etat.pos, etat.loin, etat.fenetre]
    const change = !this._montre || cle.some((x, i) => x !== this._montre[i])
    this._montre = cle
    return change
  }

  // Quand l'arbre change, les cartes glissent vers leur nouvelle place : on suit
  // des yeux ce que l'événement vient de déplacer. L'origine du plan suit la
  // carte la plus à gauche ; la caméra compense, pour que la carte de référence
  // ne saute pas, et s'écarte juste assez pour montrer ce que l'on ajoute.
  componentDidUpdate() {
    if (this.state.loin) this.peindre()
    const { app } = this.props
    const cible = app.disposition().pos
    // Un brouillon abandonné rend la vue telle qu'elle était.
    const { brouillon, events } = app.state
    if (brouillon && !this._avant) this._avant = { cam: this.cam, events }
    const retour = !brouillon && this._avant
    if (retour) this._avant = null
    const revenir = retour && retour.events === events
    if (cible === this._cible) { if (revenir) this.voler(retour.cam); return }
    const avant = this._cible
    this._cible = cible
    cancelAnimationFrame(this._pos)
    this._bouge = false
    const depart = this.state.pos
    const ids = Object.keys(cible)
    if (!Object.keys(avant).length) return this.setState({ pos: cible }, () => this.toutVoir())
    if (!ids.some(id => !depart[id] || depart[id].x !== cible[id].x || depart[id].y !== cible[id].y)) { if (revenir) this.voler(retour.cam); return this.setState({ pos: cible }) }

    const { sel, brouillon: b } = app.state
    const enJeu = (b ? Object.values(b.places).filter(Boolean).map(p => p.id) : this.idsSelection()).filter(id => cible[id])
    const repere = enJeu.find(id => depart[id]) || ids.find(id => depart[id])
    const cam0 = this.cam
    let cam1 = repere ? { ...cam0, x: cam0.x - (cible[repere].x - depart[repere].x) * cam0.z, y: cam0.y - (cible[repere].y - depart[repere].y) * cam0.z } : cam0
    if (revenir) cam1 = retour.cam
    else if (enJeu.length && (b || sel)) cam1 = montrer(cam1, this.rect(enJeu), this.zone())
    cancelAnimationFrame(this._cam)
    if (calme()) { this.poser(cam1); return this.setState({ pos: cible }) }
    this._bouge = true
    const t0 = performance.now()
    const pas = (t) => {
      const k = adoucir(Math.min(1, Math.max(0, t - t0) / DUREE))
      const pos = {}
      for (const id of ids) {
        const a = depart[id] || cible[id], z = cible[id]
        pos[id] = k === 1 ? z : { x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k }
      }
      this.poser({ z: cam0.z + (cam1.z - cam0.z) * k, x: cam0.x + (cam1.x - cam0.x) * k, y: cam0.y + (cam1.y - cam0.y) * k })
      this.setState({ pos })
      if (k < 1) this._pos = requestAnimationFrame(pas)
      else this._bouge = false
    }
    this._pos = requestAnimationFrame(pas)
  }

  // ---- caméra ----

  poser(cam) {
    this.cam = cam
    if (!this.racine) return
    this.monde.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`
    const pas = 28 * cam.z * (cam.z < 0.4 ? 4 : cam.z < 0.8 ? 2 : 1)
    this.racine.style.backgroundSize = `${pas}px ${pas}px`
    this.racine.style.backgroundPosition = `${cam.x}px ${cam.y}px`
    this.racine.dataset.loin = cam.z < LOIN ? '1' : '0'
    // Tant que ça bouge, le navigateur déplace une image toute faite ; au repos il
    // la redessine nette.
    if (!this._mouvement) { this._mouvement = true; this.monde.style.willChange = 'transform' }
    clearTimeout(this._repos)
    this._repos = setTimeout(() => { this._mouvement = false; this.monde.style.willChange = '' }, 180)
    const loin = cam.z < LOINTAIN, f = this.state.fenetre, vue = this.visible(0)
    const dedans = f && f.x <= vue.x && f.y <= vue.y && f.x + f.w >= vue.x + vue.w && f.y + f.h >= vue.y + vue.h
    // Très dézoomé depuis le dernier dessin, on montrerait trop peu ; très zoomé,
    // on garderait trop de cartes hors champ.
    if (loin !== this.state.loin) this.setState({ loin, fenetre: this.visible(MARGE) })
    else if (loin) this.peindre()
    else if (!dedans || vue.w < f.w / 6) this.setState({ fenetre: this.visible(MARGE) })
    if (this.echelle) this.echelle.textContent = Math.round(cam.z * 100) + ' %'
  }

  // La partie de l'écran que rien ne recouvre.
  zone() {
    const S = this.props.app.state
    const { width, height } = this.racine.getBoundingClientRect()
    const etroit = width < 760
    const droite = S.sel && !S.brouillon && !etroit ? 352 : 0
    const bas = (S.brouillon ? 270 : 96) + (S.frise && !S.brouillon ? height * 0.38 : 0)
    return { x: 0, y: 64, w: width - droite, h: Math.max(160, height - 64 - bas) }
  }

  rect(ids) {
    const { pos } = this.props.app.disposition()
    const ps = ids.map(i => pos[i]).filter(Boolean)
    if (!ps.length) return null
    const x = Math.min(...ps.map(p => p.x)), y = Math.min(...ps.map(p => p.y))
    return { x, y, w: Math.max(...ps.map(p => p.x)) + NODE_W - x, h: Math.max(...ps.map(p => p.y)) + NODE_H - y }
  }
  idsSelection() {
    const app = this.props.app, { sel, events } = app.state
    if (!sel) return []
    if (sel.kind === 'person') return [sel.id]
    const es = events.filter(e => sel.kind === 'event' ? e.id === sel.id : e.place === sel.id)
    return [...new Set(es.flatMap(e => e.parts.map(p => p[0])))]
  }

  // Au premier regard : tout l'arbre s'il reste lisible, sinon ses générations
  // les plus récentes. Vingt générations d'un coup ne montrent qu'une fourmilière.
  accueillir() {
    const { pos } = this.props.app.disposition(), ids = Object.keys(pos)
    const r = this.rect(ids)
    if (!r) return
    const tout = cadrer(r, this.zone())
    if (tout.z >= LISIBLE) return this.poser(tout)
    const bas = Math.max(...ids.map(id => pos[id].y))
    const recents = ids.filter(id => pos[id].y >= bas - RECENTES * ROW_H), vue = cadrer(this.rect(recents), this.zone())
    if (vue.z >= LISIBLE) return this.poser(vue)
    // Une génération trop nombreuse ne tiendrait pas non plus : on s'arrête sur
    // quelqu'un du milieu, jamais sur un vide.
    const milieu = recents.sort((a, b) => pos[a].x - pos[b].x)[recents.length >> 1]
    this.poser(cadrer(this.rect([milieu]), this.zone(), { max: LISIBLE * 1.5 }))
  }
  toutVoir(anime = true) {
    const r = this.rect(Object.keys(this.props.app.disposition().pos))
    if (r) this.voler(cadrer(r, this.zone()), anime)
  }
  voirFamille(ids) { const r = this.rect(ids); if (r) this.voler(cadrer(r, this.zone())) }
  montrerSelection() {
    const ids = this.idsSelection(), r = this.rect(ids)
    if (!r || this._bouge) return
    // Trop loin pour lire, ou trop large pour tenir : on recadre. Sinon on se
    // contente de glisser jusqu'à la carte.
    const zone = this.zone()
    if (ids.length === 1 && this.cam.z < LOIN) return this.voler(cadrer(r, zone, { max: 0.85 }))
    const tient = r.w * this.cam.z < zone.w - 48 && r.h * this.cam.z < zone.h - 48
    const cible = tient ? montrer(this.cam, r, zone) : cadrer(r, zone)
    if (cible !== this.cam) this.voler(cible)
  }
  zoomerSelection() {
    const app = this.props.app
    const ids = this.idsSelection()
    if (!ids.length) return this.toutVoir()
    const proches = app.state.sel.kind === 'person'
      ? [...ids, ...parentsOf(app.state, ids[0]), ...childrenOf(app.state, ids[0]), ...partnersOf(app.state, ids[0])]
      : ids
    this.voler(cadrer(this.rect(proches), this.zone(), { max: 1.15 }))
  }
  carteAuCentre() {
    const { pos } = this.props.app.disposition(), z = this.zone()
    const cx = (z.x + z.w / 2 - this.cam.x) / this.cam.z, cy = (z.y + z.h / 2 - this.cam.y) / this.cam.z
    const d = (id) => Math.hypot(pos[id].x + NODE_W / 2 - cx, pos[id].y + NODE_H / 2 - cy)
    return Object.keys(pos).sort((a, b) => d(a) - d(b))[0] || null
  }

  viser = (kind, id, e) => {
    e.stopPropagation()
    if (this._aGlisse || this.props.app.state.brouillon) return
    this.props.app.choisir(kind, id, { cadrer: false })
  }

  // ---- dessin ----

  trait = (d, cle, o) => {
    // Pendant une animation chaque image a ses propres points : on n'engrange pas.
    const k = cle + d
    if (!this._traits || this._traits.size > 1500) this._traits = new Map()
    if (!this._traits.has(k)) this._traits.set(k, tracer(d, cle, o))
    return this._traits.get(k)
  }

  // Ce que montre une carte. Calculé à la demande, donc pour les seules cartes à
  // l'écran, et gardé tant que l'arbre ne change pas.
  legende(p) {
    const { app } = this.props, etat = app.vu()
    if (this._etat !== etat) { this._etat = etat; this._legendes = new Map() }
    let l = this._legendes.get(p.id)
    if (!l) {
      const { vitals, familles: { nomDe } } = app.disposition()
      const v = vitals[p.id] || {}, { prenoms, nom } = decouperNom(p.name)
      const naissance = yr(v.birth || p.birth), mort = yr(v.death || p.death)
      l = {
        nomComplet: p.name, prenoms: prenoms || p.name, nom: nomDe[p.id] || nom,
        vie: naissance ? (mort ? `${naissance} – ${mort}` : naissance) : mort ? `† ${mort}` : '?',
        pct: completude(etat, p, vitals).pct, doute: doutesDe(etat, p.id).map(d => d.texte).join('\n')
      }
      this._legendes.set(p.id, l)
    }
    return l
  }

  // Qui ressort : la sélection et ses proches, ou une famille entière.
  enAvant() {
    const { app } = this.props, { sel, famille, brouillon } = app.state
    if (famille) return new Set((app.disposition().familles.liste.find(f => f.cle === famille) || { membres: [] }).membres)
    if (!sel || brouillon) return null
    const vifs = new Set(this.idsSelection())
    if (sel.kind === 'person') for (const f of [parentsOf, childrenOf, partnersOf, siblingsOf]) f(app.vu(), sel.id).forEach(i => vifs.add(i))
    return vifs
  }

  // La partie du plan à dessiner : l'écran et une marge, pour que glisser ne
  // redessine pas à chaque image.
  visible(marge) {
    const { x, y, z } = this.cam, { w, h } = this.ecran()
    return { x: (-x - w * marge) / z, y: (-y - h * marge) / z, w: w * (1 + 2 * marge) / z, h: h * (1 + 2 * marge) / z }
  }
  ecran() { return this._ecran || (this._ecran = { w: this.racine.clientWidth, h: this.racine.clientHeight }) }

  // Vu de très loin, une carte ne fait que quelques pixels : on peint des pavés
  // de couleur sur un canevas plutôt que des milliers d'éléments.
  peindre() {
    const c = this.canevas, { app } = this.props, { w, h } = this.ecran(), dpr = window.devicePixelRatio || 1
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr)
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr)
    const g = c.getContext('2d'), { x, y, z } = this.cam, pos = this.state.pos
    const style = getComputedStyle(this.racine)
    const encres = [style.getPropertyValue('--neutre'), ...Array.from({ length: NB_COULEURS }, (_, i) => style.getPropertyValue('--f' + (i + 1)))]
    const { couleurDe } = app.disposition().familles, { unions, descentes } = app.liens(pos), S = app.state
    const vifs = this.enAvant(), vue = this.visible(0), sel = S.sel && S.sel.kind === 'person' ? S.sel.id : null
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, c.width, c.height)
    g.setTransform(z * dpr, 0, 0, z * dpr, x * dpr, y * dpr)
    // Une seule passe par couleur : changer d'encre coûte plus que tracer.
    const traits = new Map()
    const tracerDans = (cle, l, enfant) => {
      if (!touche(emprise(l), vue)) return
      if (!traits.has(cle)) traits.set(cle, [])
      traits.get(cle).push(l, enfant)
    }
    for (const l of descentes) tracerDans((vifs && !vifs.has(l.enfant) ? 'e' : 'v') + (couleurDe[l.enfant] || 0), l, true)
    for (const u of unions) tracerDans(vifs && !(vifs.has(u.a) && vifs.has(u.b)) ? 'e0' : 'v0', u, false)
    g.lineWidth = Math.max(1.7, 1.1 / z)
    for (const [cle, ls] of traits) {
      g.strokeStyle = encres[+cle.slice(1)]
      g.globalAlpha = cle[0] === 'e' ? 0.12 : 0.6
      g.beginPath()
      for (let i = 0; i < ls.length; i += 2) {
        const l = ls[i], my = (l.de.y + l.vers.y) / 2
        g.moveTo(l.de.x, l.de.y)
        if (ls[i + 1]) g.bezierCurveTo(l.de.x, my, l.vers.x, my, l.vers.x, l.vers.y)
        else g.lineTo(l.vers.x, l.vers.y)
      }
      g.stroke()
    }
    for (const id in pos) {
      const p = pos[id]
      if (p.x > vue.x + vue.w || p.x + NODE_W < vue.x || p.y > vue.y + vue.h || p.y + NODE_H < vue.y) continue
      g.globalAlpha = vifs && !vifs.has(id) ? 0.2 : 1
      g.fillStyle = encres[couleurDe[id] || 0]
      g.fillRect(p.x, p.y, NODE_W, NODE_H)
    }
    if (sel && pos[sel]) {
      g.globalAlpha = 1
      g.strokeStyle = style.getPropertyValue('--encre-texte')
      g.lineWidth = 3 / z
      g.strokeRect(pos[sel].x - 5 / z, pos[sel].y - 5 / z, NODE_W + 10 / z, NODE_H + 10 / z)
    }
  }
  // Un clic sur le canevas vise la carte la plus proche, à quelques pixels près.
  carteSous(e) {
    const r = this.racine.getBoundingClientRect(), { x, y, z } = this.cam, { pos } = this.state
    const px = (e.clientX - r.left - x) / z, py = (e.clientY - r.top - y) / z
    let proche = null, d = 8 / z
    for (const id in pos) {
      const dx = Math.max(pos[id].x - px, 0, px - pos[id].x - NODE_W), dy = Math.max(pos[id].y - py, 0, py - pos[id].y - NODE_H)
      if (Math.hypot(dx, dy) < d) { d = Math.hypot(dx, dy); proche = id }
    }
    return proche
  }
  onClic = (e) => {
    const { app } = this.props
    if (this._aGlisse || app.state.brouillon) return
    const id = this.state.loin && this.carteSous(e)
    if (id) return app.choisir('person', id, { cadrer: false })
    app.setState({ sel: null, calque: null, famille: null })
  }

  monde_() {
    const { app } = this.props, { pos, fenetre: vue } = this.state
    const S = app.state, etat = app.vu(), sel = S.sel, b = S.brouillon
    const { couleurDe } = app.disposition().familles, { unions, descentes } = app.liens(pos)
    const vifs = this.enAvant()
    const lienVif = (l, ids) => sel && !b && (sel.kind === 'event' ? l.eventId === sel.id : sel.kind === 'person' && ids.includes(sel.id))
    const efface = (ids) => !!vifs && !ids.every(i => vifs.has(i))
    const erreurs = app.erreurs(), douteux = app.doutesEvenements(), titres = this.titres(etat.events)
    const connus = this.connus(S.people)
    const vus = etat.people.filter(p => pos[p.id] && touche({ x: pos[p.id].x, y: pos[p.id].y, w: NODE_W, h: NODE_H }, vue))
    return (
      <>
        <svg class="traits" width="1" height="1">
          {descentes.filter(l => touche(emprise(l), vue)).map(l => (
            <Descente key={l.eventId} ox={l.de.x} oy={l.de.y} d={cheminDescente(relatif(l))} trait={this.trait} id={l.eventId} titre={titres.get(l.eventId)} encre={couleurDe[l.enfant] || 0}
              vif={!!lienVif(l, [l.enfant, ...l.parents])} efface={efface([l.enfant])} fantome={!!b && b.id === l.eventId} viser={this.viser} />
          ))}
          {unions.filter(u => touche(emprise(u), vue)).map(u => (
            <Union key={u.cle} ox={u.de.x} oy={u.de.y} d={cheminUnion(relatif(u))} trait={this.trait} id={u.eventId} cle={u.cle} x={u.signe.x} y={u.signe.y} an={yr(u.date)}
              titre={u.eventId ? titres.get(u.eventId) : 'Parents d’un même enfant, sans mariage enregistré'} doute={douteux.get(u.eventId) || ''}
              vif={!!lienVif(u, [u.a, u.b])} efface={efface([u.a, u.b])} fantome={!!b && b.id === u.eventId} viser={this.viser} />
          ))}
          {b && etat.people.filter(p => !connus.has(p.id) && pos[p.id]).map(p => (
            <path key={p.id} class="contour-fantome" d={contourFantome(pos[p.id].x, pos[p.id].y, p.id)} />
          ))}
        </svg>
        {vus.map(p => {
          const l = this.legende(p), err = erreurs.get(p.id)
          return (
            <Carte key={p.id} id={p.id} x={pos[p.id].x} y={pos[p.id].y} {...l} erreur={err ? err.message : ''} encre={couleurDe[p.id] || 0}
              choisi={!!sel && sel.kind === 'person' && sel.id === p.id} efface={efface([p.id])} fantome={!connus.has(p.id)}
              viser={this.viser} renommer={this.renommer} />
          )
        })}
        {sel && sel.kind === 'person' && !b && pos[sel.id] && (
          <svg class="traits dessus" width="1" height="1">
            <path key={sel.id} class="boucle" pathLength="1" d={boucle(pos[sel.id].x, pos[sel.id].y, sel.id)} />
          </svg>
        )}
      </>
    )
  }
  titres(events) {
    if (this._pourTitres !== events) { this._pourTitres = events; this._titres = new Map(events.map(e => [e.id, e.title])) }
    return this._titres
  }
  connus(people) {
    if (this._pourConnus !== people) { this._pourConnus = people; this._connus = new Set(people.map(p => p.id)) }
    return this._connus
  }
  renommer = (id) => { const { app } = this.props; if (!app.state.brouillon) app.setState({ sel: { kind: 'person', id }, edition: 'name' }) }

  render() {
    const { app } = this.props
    const S = app.state, b = S.brouillon
    return (
      <div
        class="tableau" ref={(r) => { this.racine = r }}
        onPointerDown={this.onBas} onPointerMove={this.onDeplace} onPointerUp={this.onHaut} onPointerCancel={this.onHaut} onClick={this.onClic}
      >
        <canvas class="lointain" ref={(r) => { this.canevas = r }} hidden={!this.state.loin} />
        <div class="monde" ref={(r) => { this.monde = r }}>
          {!this.state.loin && this.state.fenetre && this.monde_()}
        </div>

        {!S.people.length && !b && (
          <div class="vide">
            <p class="main">Tout commence par une naissance.</p>
            <p>Un événement relie des personnes, et l’arbre se dessine tout seul.</p>
            <div class="actions">
              <button class="plein" onClick={(e) => { e.stopPropagation(); app.faire('naissance') }}><Signe nom="naissance" taille={18} />Ajouter une naissance<kbd>N</kbd></button>
              <button class="lien" onClick={(e) => { e.stopPropagation(); app.importSeed() }}>Essayer avec la famille Vasseur</button>
            </div>
          </div>
        )}

        <div class="zoom" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={() => app.faire('dezoomer')} aria-label="Dézoomer">−</button>
          <button class="echelle" ref={(r) => { this.echelle = r }} onClick={() => app.faire('tout')} title="Voir tout l’arbre (1)"></button>
          <button onClick={() => app.faire('zoomer')} aria-label="Zoomer">+</button>
        </div>
      </div>
    )
  }
}

// Les pièces du tableau ne se redessinent que si l'une de leurs propriétés change :
// sélectionner quelqu'un ne touche que les cartes qui s'allument ou s'éteignent.
class Piece extends Component {
  shouldComponentUpdate(suivant) {
    for (const k in suivant) if (suivant[k] !== this.props[k]) return true
    return false
  }
}
const teinte = (n) => n ? `var(--f${n})` : 'var(--neutre)'
const si = (v) => v ? '1' : null

class Carte extends Piece {
  render({ id, x, y, nomComplet, prenoms, nom, vie, pct, doute, erreur, encre, choisi, efface, fantome, viser, renommer }) {
    return (
      <button class="carte" tabIndex={-1} data-choisi={si(choisi)} data-efface={si(efface)} data-fantome={si(fantome)}
        style={`translate:${x}px ${y}px;--encre:${teinte(encre)};--pct:${pct}%`}
        onClick={(e) => viser('person', id, e)} onDblClick={() => renommer(id)} aria-label={nomComplet}>
        <span class="jauge" />
        <span class="prenoms">{prenoms}</span>
        <span class="nom">{nom}</span>
        <span class="vie">{vie}</span>
        {erreur ? <span class="alerte" title={erreur}>!</span> : doute && <span class="coin" title={doute}>?</span>}
      </button>
    )
  }
}

class Descente extends Piece {
  render({ ox, oy, d, trait, id, titre, encre, vif, efface, fantome, viser }) {
    return (
      <g class="lien-trait" data-vif={si(vif)} data-efface={si(efface)} data-fantome={si(fantome)} style={`--encre:${teinte(encre)}`} onClick={(e) => viser('event', id, e)}>
        <title>{titre}</title>
        <g transform={`translate(${ox},${oy})`}>
          <path class="prise" d={d} />
          <path class="feutre" d={trait(d, id)} />
        </g>
      </g>
    )
  }
}

class Union extends Piece {
  render({ ox, oy, d, trait, id, cle, x, y, an, titre, doute, vif, efface, fantome, viser }) {
    return (
      <g class="lien-trait union" data-vif={si(vif)} data-efface={si(efface)} data-fantome={si(fantome)} data-muet={si(!id)}
        onClick={(e) => id ? viser('event', id, e) : e.stopPropagation()}>
        <title>{titre}</title>
        <g transform={`translate(${ox},${oy})`}>
          <path class="prise" d={d} />
          <path class="feutre" d={trait(d, cle)} />
        </g>
        {id && (
          <g transform={`translate(${x - 13},${y - 13})`}>
            <circle class="pastille" cx="13" cy="13" r="12.500" />
            <svg x="2" y="2" width="22" height="22" viewBox="0 0 24 24" class="signe"><path d={ANNEAUX} /></svg>
          </g>
        )}
        {doute && <g class="coin-trait" transform={`translate(${x + 9},${y - 21}) rotate(5)`}><title>{doute}</title><rect width="17" height="17" /><text x="8.500" y="13.500" text-anchor="middle">?</text></g>}
        {an && <text class="annee" x={x} y={y - 19} text-anchor="middle">{an}</text>}
      </g>
    )
  }
}
