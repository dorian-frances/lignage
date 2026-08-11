// Helpers purs : formatage, surbrillance, identifiants. Aucune dépendance à l'état.

export const EVENT_TYPES = ['naissance', 'mariage', 'décès']
export const ROLES = ['sujet', 'enfant', 'père', 'mère', 'époux', 'épouse', 'témoin']

// L'arbre est déduit des rôles, pas du type seul : une naissance ne relie
// l'enfant à ses parents que via « enfant » + « père »/« mère », un couple
// n'apparaît que via « époux »/« épouse ». On attribue donc le rôle
// automatiquement selon le type et l'ordre d'ajout, plutôt que de laisser
// « sujet » — qui ne produit aucun lien.
const DEFAULT_ROLES = {
  naissance: ['enfant', 'père', 'mère'],
  mariage: ['époux', 'épouse'],
  décès: ['défunt']
}
export const defaultRole = (type, i) => (DEFAULT_ROLES[(type || '').trim().toLowerCase()] || [])[i] || 'témoin'

// Rôles qui font effectivement naître un lien dans l'arbre, par type.
export const linkingRoles = (type) => DEFAULT_ROLES[(type || '').trim().toLowerCase()] || []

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

export const missingRolesHint = (type) => {
  const t = (type || '').trim().toLowerCase()
  if (t === 'naissance') return 'les rôles « enfant » et « père » ou « mère »'
  if (t === 'mariage') return 'deux personnes avec les rôles « époux » et « épouse »'
  return ''
}

export const ini = (n) => n ? n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : ''
export const fmt = (d) => d ? d.split('-').join('.') : '—'
export const yr = (d) => d ? d.slice(0, 4) : ''
export const life = (p) => p.birth ? yr(p.birth) + '–' + (p.death ? yr(p.death) : '') : '—'
// Découpe une date partielle : « 1999 », « 1999-12 » ou « 1999-12-11 ».
const dateParts = (d) => {
  const [y, m, j] = (d || '').split('-')
  return [y ? +y : null, m ? +m : null, j ? +j : null]
}

const isoToday = (now) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`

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

  return (comparable ? '' : '≈ ') + n + ' ans' + (p.death ? ' (au décès)' : '')
}

// Découpe un nom en lignes d'au plus `max` caractères, aux espaces. Un nom
// n'est jamais tronqué : un mot plus long que `max` occupe sa ligne entière et
// déborde plutôt que de perdre des lettres — mieux vaut une carte un peu large
// qu'un patronyme amputé. Sert à dimensionner les cartes du graphe des liens.
export const wrapLabel = (text, max = 16) => {
  const mots = (text || '').trim().split(/\s+/).filter(Boolean)
  if (!mots.length) return []
  const lignes = [mots[0]]
  for (const mot of mots.slice(1)) {
    const i = lignes.length - 1
    if (lignes[i].length + 1 + mot.length <= max) lignes[i] += ' ' + mot
    else lignes.push(mot)
  }
  return lignes
}

// Découpe `text` autour de la première occurrence de `q` (pour surbrillance).
export const hl = (text, q) => {
  if (!q) return { a: text, b: '', c: '' }
  const i = (text || '').toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return { a: text, b: '', c: '' }
  return { a: text.slice(0, i), b: text.slice(i, i + q.length), c: text.slice(i + q.length) }
}

export const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').slice(0, 12) + '_' + Math.random().toString(36).slice(2, 7)

// Masque AAAA-MM-JJ : on ne garde que les chiffres et les tirets se placent
// d'eux-mêmes. Comme aucun tiret n'est ajouté avant le chiffre qui le suit,
// l'effacement arrière les retire sans blocage. Une date partielle (l'année
// seule, ou année-mois) reste valide : c'est courant en généalogie.
export const maskDate = (raw) => {
  const d = (raw || '').replace(/\D/g, '').slice(0, 8)
  if (d.length <= 4) return d
  if (d.length <= 6) return d.slice(0, 4) + '-' + d.slice(4)
  return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6)
}

// Callback-ref : focus au montage (autofocus fiable en rendu dynamique).
export const focusRef = (el) => { if (el && !el.__focused) { el.__focused = true; el.focus() } }
