import { describe, it, expect, vi } from 'vitest'

// Reproduit le déploiement réel : le front est en ligne, la table `tree_members`
// n'existe pas encore côté base.
describe('chargement des arbres quand le partage n’est pas encore déployé', () => {
  it('renvoie les arbres et se passe des adhésions', async () => {
    const from = vi.fn((table) => ({
      select: () => table === 'trees'
        ? { order: async () => ({ data: [{ id: 'a1', name: 'famille' }], error: null }) }
        : Promise.resolve({ data: null, error: { message: 'relation "tree_members" does not exist' } })
    }))
    vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ from, auth: { getSession: async () => ({ data: {} }) } }) }))
    vi.stubEnv('VITE_SUPABASE_URL', 'https://exemple.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'cle')

    const db = await import('../src/db.js')
    const { trees, membres } = await db.listTrees()
    expect(trees).toHaveLength(1)
    expect(membres).toEqual([])
  })
})
