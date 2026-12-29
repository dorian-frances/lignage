import { useState } from 'preact/hooks'
import { dateLongue, focusRef } from '../util.js'

// Le choix de l'arbre. Le dernier ouvert est mémorisé : cet écran n'apparaît
// qu'au premier lancement, ou en cliquant sur le nom de l'arbre.
export function Accueil({ app }) {
  const S = app.state
  const [nom, setNom] = useState('')
  const [confirme, setConfirme] = useState(null)
  return (
    <div class="app accueil" data-tableau={S.theme}>
      <main>
        <h1>lignage</h1>
        {/* Sans cela, un échec de chargement se confondrait avec un dossier
            vide — et l'on croirait ses arbres perdus. */}
        {S.loadError && <p class="avis erreur" role="alert"><b>L’opération a échoué.</b> Tes arbres restent dans le dossier « data ». {S.loadError}</p>}
        <ul>
          {S.trees.map(t => (
            <li key={t.id}>
              {confirme === t.id ? (
                <div class="arbre">
                  <span>Supprimer « {t.name} » et tout son contenu ?</span>
                  <button class="lien danger" onClick={() => { setConfirme(null); app.deleteTree(t.id) }}>Supprimer</button>
                  <button class="lien" onClick={() => setConfirme(null)}>Garder</button>
                </div>
              ) : (
                <>
                  <button class="arbre" onClick={() => app.openTree(t)}><b>{t.name}</b><small>créé le {dateLongue((t.created_at || '').slice(0, 10))}</small></button>
                  <button class="fermer" aria-label={`Supprimer ${t.name}`} title="Supprimer" onClick={() => setConfirme(t.id)}>×</button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={(e) => { e.preventDefault(); if (nom.trim()) app.createTree(nom) }}>
          <input ref={S.trees.length ? null : focusRef} value={nom} onInput={(e) => setNom(e.target.value)} placeholder="Nom d’un nouvel arbre" aria-label="Nom d’un nouvel arbre" />
          <button class="plein" disabled={!nom.trim()}>Créer</button>
        </form>
      </main>
    </div>
  )
}
