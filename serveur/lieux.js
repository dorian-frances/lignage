// Répertoire de villes, hors ligne : les communes de plus de 1 000 habitants du
// monde entier (GeoNames, via le paquet all-the-cities). Il ne sert qu'à proposer
// une position ; c'est l'utilisateur qui la retient.

import { createRequire } from 'node:module'

const pays = new Intl.DisplayNames(['fr'], { type: 'region' })

// « Paris 11ᵉ » se cherche comme « Paris », « St-Cloud » comme « Saint-Cloud ».
export const cleLieu = (nom) => (nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .split(/[^a-z0-9ᵉ]+/).filter(m => m && !/\d/.test(m)).map(m => ({ st: 'saint', ste: 'sainte' })[m] || m).join(' ')

export function repertoire(villes) {
  const index = new Map()
  for (const v of villes) {
    const k = cleLieu(v.name)
    if (!index.has(k)) index.set(k, [])
    index.get(k).push(v)
  }
  // `paysConnus`, du plus au moins fréquent dans l'arbre, départage les homonymes :
  // un Saint-Cloud français passe devant celui du Minnesota, plus peuplé, même si
  // l'on s'est marié une fois à Las Vegas.
  const rang = (v, connus) => connus.includes(v.country) ? connus.indexOf(v.country) : Infinity
  const parRang = (a, b) => a === b ? 0 : a - b
  return (nom, paysConnus = []) => (index.get(cleLieu(nom)) || [])
    .slice()
    .sort((a, b) => parRang(rang(a, paysConnus), rang(b, paysConnus)) || b.population - a.population)
    .slice(0, 5)
    .map(v => ({
      name: v.name, pays: v.country, region: pays.of(v.country) || v.country, habitants: v.population,
      lat: +v.loc.coordinates[1].toFixed(4), lon: +v.loc.coordinates[0].toFixed(4)
    }))
}

// Chargé à la première recherche seulement.
let chercher
export function chercherLieu(nom, paysConnus) {
  chercher = chercher || repertoire(createRequire(import.meta.url)('all-the-cities'))
  return chercher(nom, paysConnus)
}
