import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as db from '../src/db.js'

// Faux serveur : mêmes règles de version que `serveur/arbres.js`, et des écritures
// qui prennent un peu de temps — assez pour que deux envois se chevauchent.
let fichier, ecritures
beforeEach(() => {
  fichier = { people: [], events: [], places: [], version: 'v0' }
  ecritures = 0
  vi.stubGlobal('fetch', async (_url, { method, body }) => {
    const rep = (status, corps) => ({ ok: status < 400, status, json: async () => corps })
    if (method === 'GET') return rep(200, { ...fichier })
    const n = ++ecritures
    await new Promise(r => setTimeout(r, 10))
    const { version, ...recu } = JSON.parse(body)
    if (version !== fichier.version) return rep(409, { erreur: 'modifié ailleurs' })
    fichier = { ...recu, version: 'v' + n }
    return rep(200, { version: fichier.version })
  })
})

const etat = (...noms) => ({ people: noms.map(name => ({ name })), events: [], places: [] })

describe('enregistrement de l’arbre courant', () => {
  it('conserve la dernière saisie quand deux se suivent de près', async () => {
    db.setTree('a')
    await db.loadAll()
    db.saveSnapshot(etat('Anne'))
    await db.saveSnapshot(etat('Anne', 'Bruno'))
    expect(fichier.people.map(p => p.name)).toEqual(['Anne', 'Bruno'])
  })

  it('termine les écritures en attente même si l’on quitte puis rouvre l’arbre', async () => {
    db.setTree('a')
    await db.loadAll()
    db.saveSnapshot(etat('Anne'))
    db.saveSnapshot(etat('Anne', 'Bruno'))
    db.setTree(null)
    db.setTree('a')
    expect((await db.loadAll()).people).toHaveLength(2)
  })

  it('fait remonter un refus du serveur, sans bloquer la suite', async () => {
    db.setTree('a')
    await db.loadAll()
    const lu = fichier.version
    fichier.version = 'ailleurs'
    await expect(db.saveSnapshot(etat('Anne'))).rejects.toThrow('modifié ailleurs')
    fichier.version = lu
    await db.saveSnapshot(etat('Anne'))
    expect(fichier.people).toHaveLength(1)
  })

  it('dit quoi faire quand le serveur local est arrêté', async () => {
    db.setTree('a')
    await db.loadAll()
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    await expect(db.saveSnapshot(etat('Anne'))).rejects.toThrow('pnpm dev')
  })
})
