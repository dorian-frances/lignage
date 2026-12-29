// La table des raccourcis, seule source : le clavier, la barre d'outils et
// l'aide la lisent tous. Module pur.
//
// `touches` se compare à `event.key` ; `codes` à `event.code`, pour les chiffres,
// qui demandent Majuscule sur un clavier AZERTY.

export const GROUPES = [
  { titre: 'Ajouter un événement', cles: ['naissance', 'enfant', 'parents', 'mariage', 'décès'] },
  { titre: 'Se déplacer', cles: ['haut', 'bas', 'gauche', 'droite', 'chercher'] },
  { titre: 'Cadrer', cles: ['tout', 'selection', 'zoomer', 'dezoomer'] },
  { titre: 'Modifier', cles: ['modifier', 'douter', 'supprimer', 'annuler', 'retablir'] },
  { titre: 'Afficher', cles: ['carte', 'lecture', 'frise', 'incoherences', 'theme', 'aide', 'fermer'] }
]

export const RACCOURCIS = {
  naissance: { touches: ['n'], affiche: 'N', texte: 'Naissance' },
  enfant: { touches: ['e'], affiche: 'E', texte: 'Enfant de la sélection' },
  parents: { touches: ['p'], affiche: 'P', texte: 'Parents de la sélection' },
  mariage: { touches: ['m'], affiche: 'M', texte: 'Mariage' },
  décès: { touches: ['d'], affiche: 'D', texte: 'Décès' },
  haut: { touches: ['ArrowUp'], affiche: '↑', texte: 'Vers les parents' },
  bas: { touches: ['ArrowDown'], affiche: '↓', texte: 'Vers les enfants' },
  gauche: { touches: ['ArrowLeft'], affiche: '←', texte: 'Voisin de gauche' },
  droite: { touches: ['ArrowRight'], affiche: '→', texte: 'Voisin de droite' },
  chercher: { touches: ['/', ':'], affiche: '/ ou ⌘K', texte: 'Chercher' },
  tout: { codes: ['Digit1', 'Numpad1'], affiche: '1', texte: "Voir tout l'arbre" },
  selection: { codes: ['Digit2', 'Numpad2'], affiche: '2', texte: 'Zoomer sur la sélection' },
  zoomer: { touches: ['+', '='], affiche: '+', texte: 'Zoomer' },
  dezoomer: { touches: ['-', '_'], affiche: '−', texte: 'Dézoomer' },
  modifier: { touches: ['Enter'], affiche: '↵', texte: 'Modifier la sélection' },
  douter: { touches: ['v'], affiche: 'V', texte: 'À vérifier : noter un doute' },
  supprimer: { touches: ['Backspace', 'Delete'], affiche: '⌫', texte: 'Supprimer la sélection' },
  annuler: { touches: ['z'], meta: true, affiche: '⌘Z', texte: 'Annuler' },
  retablir: { touches: ['z'], meta: true, maj: true, affiche: '⇧⌘Z', texte: 'Rétablir' },
  carte: { touches: ['c'], affiche: 'C', texte: 'Carte des migrations' },
  lecture: { touches: [' '], affiche: 'Espace', texte: 'Sur la carte, lecture ou pause' },
  frise: { touches: ['f'], affiche: 'F', texte: 'Frise des vies' },
  incoherences: { touches: ['i'], affiche: 'I', texte: 'Ce qui reste à vérifier' },
  theme: { touches: ['t'], affiche: 'T', texte: 'Tableau blanc ou noir' },
  aide: { touches: ['?', 'h'], affiche: '?', texte: 'Tous les raccourcis' },
  fermer: { touches: ['Escape'], affiche: 'Échap', texte: 'Fermer, désélectionner' }
}

// L'action demandée par une frappe, ou null.
export function actionDe({ key, code, metaKey, ctrlKey, altKey, shiftKey }) {
  if (!key) return null // remplissage automatique du navigateur
  const meta = !!(metaKey || ctrlKey)
  const k = key.length === 1 ? key.toLowerCase() : key
  if (meta && k === 'k') return 'chercher'
  if (altKey) return null
  for (const [action, r] of Object.entries(RACCOURCIS)) {
    if (!!r.meta !== meta) continue
    if (r.meta && !!r.maj !== !!shiftKey) continue
    if ((r.touches || []).includes(k) || (r.codes || []).includes(code)) return action
  }
  return null
}
