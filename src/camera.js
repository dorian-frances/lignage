// La caméra du tableau : { x, y, z } où (x, y) est la position à l'écran de
// l'origine du tableau, et z l'échelle. Module pur.

export const Z_MIN = 0.03
export const Z_MAX = 2.2
const TABLEAU = { min: Z_MIN, max: Z_MAX }
const borner = (z, b) => Math.min(b.max, Math.max(b.min, z))

// Zoome en gardant immobile le point visé — c'est ce qui fait un zoom.
export function zoomerVers(cam, facteur, px, py, bornes = TABLEAU) {
  const z = borner(cam.z * facteur, bornes)
  const k = z / cam.z
  return { x: px - (px - cam.x) * k, y: py - (py - cam.y) * k, z }
}

// Cadre un rectangle du tableau dans une zone de l'écran, sans grossir au-delà
// de `max` : trois cartes n'ont pas à remplir un écran entier.
export function cadrer(rect, zone, { marge = 40, max = 1, bornes = TABLEAU } = {}) {
  const w = Math.max(rect.w, 1), h = Math.max(rect.h, 1)
  const z = borner(Math.min((zone.w - 2 * marge) / w, (zone.h - 2 * marge) / h, max), bornes)
  return { x: zone.x + (zone.w - w * z) / 2 - rect.x * z, y: zone.y + (zone.h - h * z) / 2 - rect.y * z, z }
}

// Déplacement minimal pour rendre un rectangle visible. Renvoie la même caméra
// s'il l'est déjà : sélectionner une carte à l'écran ne doit rien faire bouger.
export function montrer(cam, rect, zone, marge = 24) {
  const axe = (o, taille, debut, etendue) => {
    const a = o * cam.z, b = (o + taille) * cam.z
    return { a, b, min: debut + marge, max: debut + etendue - marge }
  }
  const glisser = (c, { a, b, min, max }) => {
    if (c + a < min || b - a > max - min) return min - a
    if (c + b > max) return max - b
    return c
  }
  const x = glisser(cam.x, axe(rect.x, rect.w, zone.x, zone.w))
  const y = glisser(cam.y, axe(rect.y, rect.h, zone.y, zone.h))
  return x === cam.x && y === cam.y ? cam : { ...cam, x, y }
}
