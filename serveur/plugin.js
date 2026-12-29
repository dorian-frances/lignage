// Branche sur le serveur de Vite le stockage des arbres (`/api/arbres`) et le
// répertoire de villes (`/api/lieux`).
// Il n'existe que le temps où `pnpm dev` tourne, et ne répond qu'à cette machine.

import path from 'node:path'
import { depot, ErreurArbre } from './arbres.js'
import { chercherLieu } from './lieux.js'

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

async function lireCorps(req) {
  const morceaux = []
  for await (const m of req) morceaux.push(m)
  try { return JSON.parse(Buffer.concat(morceaux).toString('utf8')) } catch { throw new ErreurArbre(400, 'requête illisible') }
}

// Habille une route : réponse en JSON, accès réservé à cette machine.
const servir = (traiter) => async (req, res) => {
  const repondre = (statut, corps) => {
    res.statusCode = statut
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(corps))
  }
  try {
    // Un site visité dans le même navigateur peut viser localhost : on n'accepte
    // que les pages servies par cette application.
    const origine = req.headers.origin
    if (!LOCAL.test(req.headers.host || '') || (origine && origine !== 'http://' + req.headers.host)) {
      throw new ErreurArbre(403, 'accès réservé à cette machine')
    }
    await traiter(req, repondre)
  } catch (err) {
    if (!(err instanceof ErreurArbre)) console.error('[lignage]', err)
    repondre(err.statut || 500, { erreur: err.message })
  }
}

export const gestionnaire = (arbres) => servir(async (req, repondre) => {
  const id = decodeURIComponent(req.url.split('?')[0].slice(1))
  const route = req.method + (id ? ' id' : '')
  if (route === 'GET') return repondre(200, arbres.lister())
  if (route === 'POST') return repondre(201, arbres.creer(await lireCorps(req)))
  if (route === 'GET id') return repondre(200, arbres.lire(id))
  if (route === 'PUT id') return repondre(200, arbres.enregistrer(id, await lireCorps(req)))
  if (route === 'DELETE id') { arbres.supprimer(id); return repondre(200, {}) }
  throw new ErreurArbre(405, 'opération inconnue')
})

const lieux = servir((req, repondre) => {
  const q = new URL(req.url, 'http://localhost').searchParams
  repondre(200, chercherLieu(q.get('nom'), (q.get('pays') || '').split(',')))
})

export function stockageLocal() {
  const brancher = (serveur) => {
    serveur.middlewares.use('/api/lieux', lieux)
    serveur.middlewares.use('/api/arbres', gestionnaire(depot(path.join(serveur.config.root, 'data'))))
  }
  return { name: 'lignage-stockage-local', configureServer: brancher, configurePreviewServer: brancher }
}
