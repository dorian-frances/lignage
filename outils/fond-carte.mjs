// Prépare le fond de carte, une fois pour toutes : `node outils/fond-carte.mjs`.
// Décoder et projeter les côtes du monde prenait une seconde à chaque ouverture ;
// l'application ne charge plus que des tracés prêts à peindre.

import fs from 'node:fs'
import { geoMercator, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { ECHELLE } from '../src/carte.js'

const monde = JSON.parse(fs.readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)))
const dessiner = geoPath(geoMercator().scale(ECHELLE).translate([0, 0]))
const noms = new Intl.DisplayNames(['fr'], { type: 'region' })
// L'atlas désigne les pays par leur code numérique (250) : `Intl` le ramène à deux
// lettres (FR), puis au nom français.
const nom = (code) => { try { return noms.of(new Intl.Locale('und-' + code).region) } catch { return '' } }
const n = (v) => Math.round(v * 100)

// Chemin en centièmes d'unité et en relatif : deux fois plus court. Un point qui ne
// s'écarte pas de TOLERANCE ne se verrait pas, même au zoom le plus fort.
const TOLERANCE = 2
const compacter = (d) => d.split('M').filter(Boolean).map(sous => {
  const pts = sous.replace('Z', '').split('L').map(p => p.split(',').map(v => n(+v)))
  const garde = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0)
  const out = [garde[0]]
  for (let i = 1; i < garde.length - 1; i++) {
    const a = out[out.length - 1], b = garde[i], c = garde[i + 1]
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
    if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / l > TOLERANCE) out.push(b)
  }
  if (garde.length > 1) out.push(garde[garde.length - 1])
  let s = `M${out[0]}`
  for (let i = 1; i < out.length; i++) s += (i === 1 ? 'l' : ' ') + `${out[i][0] - out[i - 1][0]},${out[i][1] - out[i - 1][1]}`
  return s + 'z'
}).join('')

const pays = feature(monde, monde.objects.countries).features
  .filter(f => f.id !== '010') // l'Antarctique s'étire à l'infini en Mercator
  .map(f => {
    // Le nom s'écrit au milieu de la plus grande terre : le centre de la France,
    // outre-mer compris, tombe dans l'Atlantique.
    const terres = f.geometry.type === 'Polygon' ? [f.geometry] : f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c }))
    const terre = terres.reduce((a, b) => dessiner.area(b) > dessiner.area(a) ? b : a)
    const [x, y] = dessiner.centroid(terre), [[x0], [x1]] = dessiner.bounds(terre)
    return { nom: nom(f.id), d: compacter(dessiner(f)), cadre: dessiner.bounds(f).flat().map(n), x: n(x), y: n(y), large: n(x1 - x0) }
  })
fs.writeFileSync(new URL('../src/fond-carte.json', import.meta.url), JSON.stringify(pays))
console.log(pays.length, 'pays,', Math.round(fs.statSync(new URL('../src/fond-carte.json', import.meta.url)).size / 1024), 'Ko')
