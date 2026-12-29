// Frise chronologique familiale : une vie, une barre. Module pur, sans Preact
// ni DOM — les positions sont rendues en années décimales, la vue se charge
// seule de les convertir en pixels ou en pourcentages.

import { eventsOf } from './model.js'

// Une date partielle est ramenée au début de sa période : « 1917 » vaut 1917.0,
// « 1917-07 » vaut 1917.5. Approximer vers le bas est sans conséquence à
// l'échelle d'une frise, et évite de prétendre une précision qu'on n'a pas.
export function anneeDecimale(d) {
  const [y, m, j] = (d || '').split('-')
  if (!y) return null
  return +y + ((m ? +m - 1 : 0) / 12) + ((j ? +j - 1 : 0) / 365)
}

// Au-delà de cet âge sans décès connu, on cesse de présumer la personne
// vivante : sa barre s'arrête à ce que l'on sait, et le signale.
export const AGE_PRESUME_MAX = 110

// Graduations : on cherche le pas qui découpe la période en une douzaine de
// repères au plus, faute de quoi les libellés se chevauchent.
export function pasDeGraduation(etendue) {
  for (const pas of [1, 2, 5, 10, 20, 25, 50, 100]) if (etendue / pas <= 12) return pas
  return 200
}

export function graduations(debut, fin) {
  const pas = pasDeGraduation(fin - debut)
  const out = []
  for (let a = Math.ceil(debut / pas) * pas; a <= fin; a += pas) out.push(a)
  return out
}

// Dispose les vies. `vitals` porte les dates déduites des événements ; `now`
// est injecté pour que le calcul ne dépende pas du jour d'exécution.
export function layoutFrise(people, events, { vitals = {}, now = new Date() } = {}) {
  const maintenant = now.getFullYear() + now.getMonth() / 12
  const lignes = []
  const sansDate = []

  for (const p of people) {
    const v = vitals[p.id] || {}
    const naissance = anneeDecimale(v.birth || p.birth)
    if (naissance == null) { sansDate.push({ id: p.id, name: p.name }); continue }

    const deces = anneeDecimale(v.death || p.death)
    const evenements = eventsOf({ events }, p.id)
      .filter(e => e.date)
      .map(e => ({ id: e.id, annee: anneeDecimale(e.date), date: e.date, type: e.type, title: e.title }))
      .filter(e => e.annee != null)
      .sort((a, b) => a.annee - b.annee)

    let fin, etat
    if (deces != null) {
      fin = deces
      etat = 'decede'
    } else if (maintenant - naissance <= AGE_PRESUME_MAX) {
      fin = maintenant
      etat = 'vivant'
    } else {
      // Ni décès connu, ni longévité plausible : on ne prolonge pas au-delà de
      // ce que les événements attestent, et l'on marque l'incertitude.
      fin = Math.max(naissance, ...evenements.map(e => e.annee))
      etat = 'inconnu'
    }

    // Les dates brutes voyagent avec la ligne : l'année décimale sert à placer,
    // jamais à afficher — l'arrondir vieillirait Émile d'un an.
    lignes.push({
      id: p.id, name: p.name,
      debut: naissance, fin: Math.max(fin, naissance),
      dateDebut: v.birth || p.birth, dateFin: v.death || p.death || null,
      etat, evenements
    })
  }

  lignes.sort((a, b) => a.debut - b.debut || a.name.localeCompare(b.name))

  if (!lignes.length) return { debut: null, fin: null, lignes, sansDate, graduations: [] }

  const debut = Math.min(...lignes.map(l => l.debut))
  const fin = Math.max(...lignes.map(l => l.fin))
  // Une marge évite que la première et la dernière barre ne touchent les bords.
  const marge = Math.max(1, (fin - debut) * 0.02)
  const d = debut - marge, f = fin + marge

  return { debut: d, fin: f, lignes, sansDate, graduations: graduations(d, f), maintenant }
}
