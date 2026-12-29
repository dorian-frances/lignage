import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { depot } from '../serveur/arbres.js'
import { gestionnaire } from '../serveur/plugin.js'

let dossier, arbres
beforeEach(() => {
  dossier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lignage-')), 'data')
  arbres = depot(dossier)
})
afterEach(() => fs.rmSync(path.dirname(dossier), { recursive: true }))

const contenu = { people: [{ id: 'p', name: 'Émile' }], events: [{ id: 'e', parts: [['p', 'enfant']] }], places: [] }
const statut = (f) => { try { f() } catch (e) { return e.statut } }

describe('stockage des arbres sur le disque', () => {
  it('n’a aucun arbre tant que le dossier n’existe pas', () => {
    expect(arbres.lister()).toEqual([])
  })

  it('relit ce qui a été enregistré, sans perdre le nom ni la date de création', () => {
    const cree = arbres.creer({ id: 'famille_a1', name: 'famille' })
    arbres.enregistrer('famille_a1', { ...contenu, version: arbres.lire('famille_a1').version })
    expect(depot(dossier).lire('famille_a1')).toMatchObject(contenu)
    expect(depot(dossier).lister()).toEqual([cree])
  })

  it('refuse d’écraser un fichier modifié entre-temps', () => {
    arbres.creer({ id: 'famille_a1', name: 'famille' })
    const { version } = arbres.lire('famille_a1')
    arbres.enregistrer('famille_a1', { ...contenu, version })
    expect(statut(() => arbres.enregistrer('famille_a1', { people: [], events: [], places: [], version }))).toBe(409)
    expect(arbres.lire('famille_a1').people).toHaveLength(1)
  })

  it('ne recrée pas un arbre par-dessus un autre', () => {
    arbres.creer({ id: 'famille_a1', name: 'famille' })
    expect(statut(() => arbres.creer({ id: 'famille_a1', name: 'autre' }))).toBe(409)
  })

  it('signale un fichier illisible au lieu de le prendre pour un arbre vide', () => {
    arbres.creer({ id: 'famille_a1', name: 'famille' })
    fs.writeFileSync(path.join(dossier, 'famille_a1.json'), '{ "people": [')
    expect(() => arbres.lire('famille_a1')).toThrow('fichier illisible')
    expect(() => arbres.lister()).toThrow('fichier illisible')
  })

  it('refuse un contenu incomplet', () => {
    arbres.creer({ id: 'famille_a1', name: 'famille' })
    const { version } = arbres.lire('famille_a1')
    expect(statut(() => arbres.enregistrer('famille_a1', { people: [], version }))).toBe(400)
  })

  it('ne sort jamais du dossier', () => {
    fs.writeFileSync(path.join(path.dirname(dossier), 'secret.json'), '{}')
    for (const id of ['../secret', '..', 'a/b', '']) expect(statut(() => arbres.lire(id))).toBe(400)
  })
})

describe('accès au serveur local', () => {
  let serveur, port
  beforeEach(async () => {
    arbres.creer({ id: 'famille_a1', name: 'famille' })
    serveur = http.createServer(gestionnaire(arbres))
    await new Promise(r => serveur.listen(0, '127.0.0.1', r))
    port = serveur.address().port
  })
  afterEach(() => new Promise(r => serveur.close(r)))

  const demander = (headers, method = 'GET', url = '/') => new Promise((res, rej) => {
    http.request({ host: '127.0.0.1', port, method, path: url, headers, agent: false }, r => { r.resume(); res(r.statusCode) }).on('error', rej).end()
  })

  it('répond à l’application ouverte sur cette machine', async () => {
    expect(await demander({ host: `localhost:${port}`, origin: `http://localhost:${port}` })).toBe(200)
  })

  it('refuse une page d’un autre site, même ouverte sur cette machine', async () => {
    expect(await demander({ host: `localhost:${port}`, origin: 'https://ailleurs.fr' }, 'DELETE', '/famille_a1')).toBe(403)
    expect(await demander({ host: 'ailleurs.fr' })).toBe(403)
    expect(arbres.lister()).toHaveLength(1)
  })
})
