import { Component } from 'preact'
import { zoomerVers } from '../camera.js'

const SEUIL_GLISSE = 4   // en deçà, c'est un clic, pas un déplacement
export const DUREE = 320
export const calme = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const adoucir = (t) => 1 - Math.pow(1 - t, 3)

// Une surface que l'on déplace et que l'on zoome : le tableau, la carte. Chacune
// fournit `racine`, `poser(cam)` et `zone()`.
export class Vue extends Component {
  cam = { x: 0, y: 0, z: 1 }
  bornes = undefined

  voler(cible, anime = true) {
    cancelAnimationFrame(this._cam)
    if (!anime || calme()) return this.poser(cible)
    const a = this.cam, t0 = performance.now()
    const pas = (t) => {
      const k = adoucir(Math.min(1, (t - t0) / DUREE))
      // L'échelle s'interpole en proportion, sinon le mouvement paraît accélérer.
      const z = a.z * Math.pow(cible.z / a.z, k)
      const m = Math.abs(cible.z - a.z) < 1e-6 ? k : (z - a.z) / (cible.z - a.z)
      this.poser({ x: a.x + (cible.x - a.x) * m, y: a.y + (cible.y - a.y) * m, z })
      if (k < 1) this._cam = requestAnimationFrame(pas)
      else this.poser(cible)
    }
    this._cam = requestAnimationFrame(pas)
  }

  zoomer(f) {
    const z = this.zone()
    this.voler(zoomerVers(this.cam, f, z.x + z.w / 2, z.y + z.h / 2, this.bornes))
  }

  // ---- souris et pavé tactile ----

  // Deux doigts déplacent, pincer zoome : les gestes d'un tableau blanc.
  onRoue = (e) => {
    e.preventDefault()
    cancelAnimationFrame(this._cam)
    const f = e.deltaMode === 1 ? 16 : 1
    if (e.ctrlKey || e.metaKey) {
      const r = this.racine.getBoundingClientRect()
      this.poser(zoomerVers(this.cam, Math.exp(-e.deltaY * f * 0.01), e.clientX - r.left, e.clientY - r.top, this.bornes))
    } else this.poser({ ...this.cam, x: this.cam.x - e.deltaX * f, y: this.cam.y - e.deltaY * f })
  }
  onBas = (e) => {
    if (e.button > 1) return
    cancelAnimationFrame(this._cam)
    this.glisse = { x: e.clientX, y: e.clientY, cam: this.cam, bouge: false, id: e.pointerId }
  }
  onDeplace = (e) => {
    const g = this.glisse
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.bouge) {
      if (Math.hypot(dx, dy) < SEUIL_GLISSE) return
      g.bouge = true
      this.racine.setPointerCapture(g.id)
      this.racine.dataset.glisse = '1'
    }
    this.poser({ ...g.cam, x: g.cam.x + dx, y: g.cam.y + dy })
  }
  onHaut = () => {
    // Le clic arrive juste après : on garde la trace du déplacement jusque-là.
    this._aGlisse = !!(this.glisse && this.glisse.bouge)
    this.glisse = null
    this.racine.dataset.glisse = '0'
    setTimeout(() => { this._aGlisse = false }, 0)
  }
}
