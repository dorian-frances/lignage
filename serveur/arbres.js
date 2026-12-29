// Stockage des arbres sur le disque : un fichier JSON par arbre, dans `data/`.
// Aucune dépendance à Vite ni au réseau — ce module est couvert par les tests.

import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

export class ErreurArbre extends Error {
  constructor(statut, message) { super(message); this.statut = statut }
}

const empreinte = (texte) => createHash('sha1').update(texte).digest('hex')

export function depot(dossier) {
  // L'identifiant devient un nom de fichier : on n'accepte que la forme produite
  // par `slug()`, sans quoi il permettrait de sortir du dossier.
  const fichier = (id) => {
    if (!/^[a-z0-9_]{1,60}$/.test(id || '')) throw new ErreurArbre(400, "identifiant d'arbre invalide")
    return path.join(dossier, id + '.json')
  }

  const lireTexte = (id) => {
    const f = fichier(id)
    if (!fs.existsSync(f)) throw new ErreurArbre(404, `arbre introuvable (data/${id}.json)`)
    return fs.readFileSync(f, 'utf8')
  }

  // Un fichier illisible est une erreur, jamais un arbre vide : la première
  // saisie écraserait sinon des données encore réparables.
  const analyser = (id, texte) => {
    try { return JSON.parse(texte) } catch { throw new ErreurArbre(500, `fichier illisible : data/${id}.json`) }
  }

  // Écriture dans un fichier voisin puis renommage : une coupure en cours de
  // route laisse l'ancienne version intacte.
  const ecrire = (arbre) => {
    const f = fichier(arbre.id)
    const texte = JSON.stringify(arbre, null, 2) + '\n'
    fs.mkdirSync(dossier, { recursive: true })
    fs.writeFileSync(f + '.tmp', texte)
    fs.renameSync(f + '.tmp', f)
    return empreinte(texte)
  }

  return {
    lister() {
      if (!fs.existsSync(dossier)) return []
      return fs.readdirSync(dossier)
        .filter(n => n.endsWith('.json'))
        .map(n => {
          const id = n.slice(0, -5)
          const { name, created_at } = analyser(id, lireTexte(id))
          return { id, name, created_at }
        })
        .sort((a, b) => (a.created_at || '') < (b.created_at || '') ? -1 : 1)
    },

    lire(id) {
      const texte = lireTexte(id)
      const { people, events, places } = analyser(id, texte)
      return { people, events, places, version: empreinte(texte) }
    },

    creer({ id, name }) {
      if (fs.existsSync(fichier(id))) throw new ErreurArbre(409, 'cet arbre existe déjà')
      const created_at = new Date().toISOString()
      ecrire({ id, name, created_at, people: [], events: [], places: [] })
      return { id, name, created_at }
    },

    // Chaque enregistrement remplace tout le contenu. `version` est l'empreinte
    // du fichier tel que l'appelant l'a lu : si le fichier a changé depuis (autre
    // onglet, édition à la main), on refuse plutôt que d'effacer ce changement.
    enregistrer(id, { people, events, places, version }) {
      if (![people, events, places].every(Array.isArray)) throw new ErreurArbre(400, 'contenu incomplet')
      const texte = lireTexte(id)
      if (version !== empreinte(texte)) {
        throw new ErreurArbre(409, 'le fichier a été modifié ailleurs — recharger la page')
      }
      const { name, created_at } = analyser(id, texte)
      return { version: ecrire({ id, name, created_at, people, events, places }) }
    },

    supprimer(id) {
      lireTexte(id)
      fs.unlinkSync(fichier(id))
    }
  }
}
