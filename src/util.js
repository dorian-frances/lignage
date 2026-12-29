// Helpers purs : formatage, surbrillance, identifiants. Aucune dépendance à l'état.

// L'arbre est déduit des rôles, pas du type seul : une naissance ne relie
// l'enfant à ses parents que via « enfant » + « père »/« mère », un couple
// n'apparaît que via « époux »/« épouse ». Chaque type offre donc des places
// nommées, dans l'ordre où on les remplit ; toute autre personne est témoin.
export const PLACES = {
  naissance: ['enfant', 'père', 'mère'],
  mariage: ['époux', 'épouse'],
  décès: ['défunt']
}

// Un événement ne rejoint l'arbre que si ses rôles sont ceux attendus : sinon
// il existe bien, mais ne relie personne.
export const eventLinks = (type, roles) => {
  const t = (type || '').trim().toLowerCase()
  // Une naissance sans parents connus est légitime — c'est une racine de
  // l'arbre : elle ne relie personne, mais elle date la fiche. On ne signale
  // que les cas où des personnes sont rattachées sans rôle exploitable.
  if (t === 'naissance') return roles.length < 2 || (roles.includes('enfant') && (roles.includes('père') || roles.includes('mère')))
  if (t === 'mariage') return roles.filter(r => r === 'époux' || r === 'épouse').length >= 2
  return true
}

export const yr = (d) => d ? d.slice(0, 4) : ''
export const life = (p) => p.birth ? yr(p.birth) + '–' + (p.death ? yr(p.death) : '') : '—'
// Découpe une date partielle : « 1999 », « 1999-12 » ou « 1999-12-11 ».
const dateParts = (d) => {
  const [y, m, j] = (d || '').split('-')
  return [y ? +y : null, m ? +m : null, j ? +j : null]
}

const isoToday = (now) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`

const AGE_MAX_VIVANT = 115

// Âge révolu : on retire une année tant que l'anniversaire de l'année en cours
// n'est pas passé. Une date partielle (l'année seule) ne permet qu'un ordre de
// grandeur — on le signale plutôt que d'afficher un chiffre faussement précis.
export const age = (p, now = new Date()) => {
  if (!p.birth) return '—'
  const [ny, nm, nj] = dateParts(p.birth)
  const [fy, fm, fj] = dateParts(p.death || isoToday(now))
  if (ny == null || fy == null) return '—'

  let n = fy - ny
  const comparable = nm != null && fm != null
  if (comparable && (fm < nm || (fm === nm && nj != null && fj != null && fj < nj))) n -= 1
  if (n < 0) return '—'
  // Sans décès connu, personne n'a 187 ans : on ignore seulement quand il est mort.
  if (!p.death && n > AGE_MAX_VIVANT) return '—'

  return (comparable ? '' : '≈ ') + n + ' ans'
}

// Découpe `text` autour de la première occurrence de `q` (pour surbrillance).
export const hl = (text, q) => {
  if (!q) return { a: text, b: '', c: '' }
  const i = (text || '').toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return { a: text, b: '', c: '' }
  return { a: text.slice(0, i), b: text.slice(i, i + q.length), c: text.slice(i + q.length) }
}

// Un nom saisi tout en capitales se lit mal au milieu d'une phrase.
export const nomLieu = (l) => l.name !== l.name.toUpperCase() ? l.name
  : l.name.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())

export const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').slice(0, 12) + '_' + Math.random().toString(36).slice(2, 7)

// ---- dates en toutes lettres ----

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// « 4 novembre 1916 », « juillet 1970 » ou « 1970 » selon ce que l'on sait.
export const dateLongue = (d) => {
  const [y, m, j] = dateParts(d)
  if (y == null) return ''
  return [j ? (j === 1 ? '1er' : j) : null, m ? MOIS[m - 1] : null, y].filter(Boolean).join(' ')
}
// Avec sa préposition, pour s'insérer dans une phrase : « le 4 novembre 1916 ».
export const quand = (d) => d ? ((d.split('-').length > 2 ? 'le ' : 'en ') + dateLongue(d)) : ''

const joursDansMois = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()

// Lit une date comme on l'écrit — « 25/08/1922 », « 25 août 1922 », « août
// 1922 », « 1922 », « 1922-08-25 », « 19220825 » — et la rend en AAAA-MM-JJ,
// partielle si elle l'est. `null` quand elle est incompréhensible ou impossible :
// mieux vaut redemander que d'enregistrer un 31 février.
export const lireDate = (texte) => {
  const t = sansAccent((texte || '').trim()).replace(/^(le|en)\s+/, '')
  if (!t) return ''
  let y, m, j, x
  if ((x = /^(\d{4})(?:[-/. ](\d{1,2})(?:[-/. ](\d{1,2}))?)?$/.exec(t))) [, y, m, j] = x
  else if ((x = /^(\d{4})(\d{2})(\d{2})?$/.exec(t))) [, y, m, j] = x
  else if ((x = /^(?:(\d{1,2})[-/. ])?(\d{1,2})[-/. ](\d{4})$/.exec(t))) [, j, m, y] = x
  else if ((x = /^(?:(\d{1,2})(?:er)?\s+)?([a-z]{3,})\.?\s+(\d{4})$/.exec(t))) {
    const trouves = MOIS.map(sansAccent).map((n, i) => [n, i + 1]).filter(([n]) => n.startsWith(x[2]))
    if (trouves.length !== 1) return null
    ;[, j, , y] = x
    m = trouves[0][1]
  } else return null
  if (m != null && (+m < 1 || +m > 12)) return null
  if (j != null && (+j < 1 || +j > joursDansMois(+y, +m))) return null
  return [y, m, j].filter(v => v != null).map((v, i) => i ? String(+v).padStart(2, '0') : v).join('-')
}

// « de Carole », « d'Inès ».
export const de = (nom) => (/^[aeiouh]/.test(sansAccent(nom || '')) ? "d'" : 'de ') + nom

// « Anne », « Anne et Paul », « Anne, Paul et Zoé ».
export const liste = (xs) => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' et ' + xs[xs.length - 1]

// Callback-ref : focus au montage (autofocus fiable en rendu dynamique).
export const focusRef = (el) => { if (el && !el.__focused) { el.__focused = true; el.focus() } }
