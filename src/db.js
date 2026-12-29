// Couche de persistance : les arbres sont des fichiers JSON du dossier `data/`,
// lus et écrits par le serveur local (cf. `serveur/`).
// Toutes les mutations sont optimistes côté UI ; la persistance se fait ici, en arrière-plan.
// Les données appartiennent toujours à un arbre (`setTree` avant tout accès).

const LAST_TREE_KEY = 'lignage-last-tree'

let currentTree = null
export function setTree(id) { currentTree = id }

export const getLastTree = () => localStorage.getItem(LAST_TREE_KEY)
export const rememberTree = (id) => localStorage.setItem(LAST_TREE_KEY, id)
export const forgetLastTree = () => localStorage.removeItem(LAST_TREE_KEY)

async function api(method, id, corps, racine = '/api/arbres') {
  let rep
  try {
    rep = await fetch(racine + (id ? '/' + encodeURIComponent(id) : ''), {
      method,
      ...(corps && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
    })
  } catch {
    throw new Error("le serveur local ne répond pas — relancer « pnpm dev »")
  }
  const contenu = await rep.json().catch(() => ({}))
  if (!rep.ok) throw new Error(contenu.erreur || 'erreur ' + rep.status)
  return contenu
}

// ---- arbres ----

export const listTrees = () => api('GET')
export const createTree = ({ id, name }) => api('POST', null, { id, name })
export const deleteTree = (id) => api('DELETE', id)

// ---- répertoire de villes ----

// Positions possibles d'un lieu, la plus probable d'abord.
export const chercherLieu = (nom, pays = []) =>
  api('GET', null, null, '/api/lieux?' + new URLSearchParams({ nom, pays: pays.join(',') }))

// ---- contenu de l'arbre courant ----

// Empreinte de chaque fichier tel qu'on l'a lu ou écrit en dernier : le serveur
// refuse l'écriture si elle ne correspond plus.
const versions = {}

// Les écritures se suivent une à une : deux instantanés envoyés de front
// pourraient arriver dans le désordre, et le plus ancien l'emporter.
let file = Promise.resolve()

export async function loadAll() {
  const id = currentTree
  await file // rouvrir un arbre ne doit pas devancer sa dernière écriture
  const { version, ...contenu } = await api('GET', id)
  versions[id] = version
  return contenu
}

export function saveSnapshot({ people, events, places }) {
  const id = currentTree
  if (!id) return Promise.resolve()
  const envoi = file.then(async () => {
    const { version } = await api('PUT', id, { people, events, places, version: versions[id] })
    versions[id] = version
  })
  file = envoi.catch(() => {})
  return envoi
}
