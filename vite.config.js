import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { stockageLocal } from './serveur/plugin.js'

// `localhost` et rien d'autre : l'application n'est pas visible du réseau.
const serveur = { host: 'localhost', port: 5173, strictPort: true }

export default defineConfig({
  plugins: [preact(), stockageLocal()],
  server: {
    ...serveur,
    // Les arbres sont des données, pas du code : les enregistrer ne doit pas
    // recharger la page.
    watch: { ignored: ['**/data/**'] }
  },
  preview: serveur
})
