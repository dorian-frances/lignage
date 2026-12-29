// Géométrie de la carte : projection, arcs des trajets, étiquettes. Module pur.

export const BORNES = { min: 0.25, max: 60 }
export const ECHELLE = 1000
const RAD = Math.PI / 180

// Projection de Mercator, la même que celle du fond (`outils/fond-carte.mjs`).
export const projeter = (l) => ({ x: ECHELLE * l.lon * RAD, y: -ECHELLE * Math.log(Math.tan(Math.PI / 4 + l.lat * RAD / 2)) })
export const situer = (x, y) => ({
  lat: +((2 * Math.atan(Math.exp(-y / ECHELLE)) - Math.PI / 2) / RAD).toFixed(4),
  lon: +(x / ECHELLE / RAD).toFixed(4)
})

// L'arc d'un trajet entre deux points de l'écran. Il penche toujours du même
// côté par rapport à son sens de marche : l'aller et le retour ne se recouvrent
// pas. `rang` écarte ceux qui font le même voyage.
export function arc(a, b, rang = 0) {
  const dx = b.x - a.x, dy = b.y - a.y
  const k = 0.16 + rang * 0.075
  return { a, b, c: { x: (a.x + b.x) / 2 + dy * k, y: (a.y + b.y) / 2 - dx * k } }
}

const entre = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })

// Le début d'un arc, jusqu'à la fraction `t` (de Casteljau) : le trait s'allonge
// sans que sa courbure change. `b` est alors la position du voyageur.
export function debutArc({ a, b, c }, t) {
  const c1 = entre(a, c, t), c2 = entre(c, b, t)
  return { a, c: c1, b: entre(c1, c2, t) }
}

// Pointe de flèche au milieu de l'arc : { x, y, angle } en degrés.
export function milieuArc({ a, b, c }) {
  const m = entre(entre(a, c, 0.5), entre(c, b, 0.5), 0.5)
  return { ...m, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }
}

// Ceux qui font le même voyage reçoivent des rangs distincts. `voyages` : couples
// [départ, arrivée].
export function rangs(voyages) {
  const vus = {}
  return voyages.map(v => { const k = v.join('>'); vus[k] = (vus[k] ?? -1) + 1; return vus[k] })
}

// De loin, les communes d'une même agglomération se chevauchent : elles ne font
// qu'un point, au nom de la plus habitée. Foyers triés par importance ; `ecart`
// en unités de la carte.
export function regrouper(foyers, ecart) {
  const groupes = []
  for (const f of foyers) {
    const p = projeter(f.lieu)
    const g = groupes.find(g => Math.hypot(g.x - p.x, g.y - p.y) < ecart)
    if (g) g.foyers.push(f)
    else groupes.push({ id: f.lieu.id, ...p, foyers: [f] })
  }
  return groupes
}

const HAUTEUR = 18, PAR_LETTRE = 7.6

// Place les étiquettes, les plus importantes d'abord, à droite, à gauche, au-dessus
// ou au-dessous de leur point. Celle qui ne tient nulle part est omise : zoomer
// lui fera de la place. Points : { id, x, y, r, texte }.
export function placerEtiquettes(points, cadre = null) {
  const prises = points.map(p => [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r])
  const touche = (r, s) => r[0] < s[2] && s[0] < r[2] && r[1] < s[3] && s[1] < r[3]
  const out = []
  points.forEach((p, i) => {
    if (!p.texte) return
    const w = p.texte.length * PAR_LETTRE, e = p.r + 5
    const essais = [
      { x: p.x + e, y: p.y, ancre: 'start', boite: [p.x + e, p.y - 9, p.x + e + w, p.y + 9] },
      { x: p.x - e, y: p.y, ancre: 'end', boite: [p.x - e - w, p.y - 9, p.x - e, p.y + 9] },
      { x: p.x, y: p.y - e - 7, ancre: 'middle', boite: [p.x - w / 2, p.y - e - HAUTEUR, p.x + w / 2, p.y - e] },
      { x: p.x, y: p.y + e + 7, ancre: 'middle', boite: [p.x - w / 2, p.y + e, p.x + w / 2, p.y + e + HAUTEUR] }
    ]
    const libre = essais.find(({ boite }) =>
      !prises.some((q, k) => k !== i && touche(boite, q)) &&
      (!cadre || (boite[0] >= cadre[0] && boite[2] <= cadre[2] && boite[1] >= cadre[1] && boite[3] <= cadre[3])))
    if (!libre) return
    prises.push(libre.boite)
    out.push({ id: p.id, x: libre.x, y: libre.y, ancre: libre.ancre, texte: p.texte })
  })
  return out
}
