import { useState } from 'preact/hooks'

// Ce qui entoure le tableau : le nom de l'arbre, les familles et leurs
// couleurs, les incohérences et les réglages.
const VISIBLES = 8 // autant que de couleurs : au-delà, elles se répètent

export function Entete({ app }) {
  const [toutes, setToutes] = useState(false)
  const S = app.state
  const familles = app.famillesParActualite(), liste = familles
  const ano = app.anomalies(), doutes = app.doutes(), total = ano.length + doutes.length
  return (
    <>
      <header class="titre">
        <button onClick={() => app.closeTree()} title="Changer d’arbre"><b>{S.tree.name}</b></button>
      </header>

      {S.saveError && <div class="non-enregistre" role="alert"><b>Non enregistré.</b> {S.saveError}</div>}

      <div class="reglages">
        {total > 0 && (
          <button class={ano.length ? 'signal' : ''} aria-expanded={S.calque === 'incoherences'} onClick={() => app.faire('incoherences')} title="Ce qui reste à vérifier (I)">
            {total} à vérifier
          </button>
        )}
        <button onClick={() => app.faire('theme')} title="Tableau blanc ou noir (T)">{S.theme === 'blanc' ? 'Tableau noir' : 'Tableau blanc'}</button>
        <button onClick={() => app.faire('aide')} title="Tous les raccourcis (?)">Raccourcis <kbd>?</kbd></button>
      </div>

      {S.calque === 'incoherences' && (
        <div class="feuille incoherences">
          <h2>{total ? 'À vérifier' : 'Rien à vérifier'}</h2>
          {!total && <p>Aucune contradiction dans les dates et les liens, aucun doute noté. <kbd>V</kbd> en note un sur la sélection.</p>}
          {ano.length > 0 && doutes.length > 0 && <h3>L’arbre se contredit</h3>}
          {ano.map((a, i) => (
            <button key={i} class="rang" onClick={() => a.eventId ? app.choisir('event', a.eventId) : app.choisir('person', a.personId)}>
              <span class={a.gravite === 'erreur' ? 'alerte' : 'alerte doute'}>{a.gravite === 'erreur' ? '!' : '?'}</span>
              <span>{a.message}</span>
            </button>
          ))}
          {ano.length > 0 && doutes.length > 0 && <h3>Tes doutes</h3>}
          {doutes.map(d => (
            <button key={d.kind + d.id} class="rang" onClick={() => app.choisir(d.kind, d.id)}>
              <span class="coin">?</span>
              <span><b>{d.nom}</b><br />{d.texte}</span>
            </button>
          ))}
        </div>
      )}

      {liste.length > 0 && !S.frise && (
        <div class="legende" aria-label="Familles">
          {(toutes ? familles : familles.slice(0, VISIBLES)).map(f => (
            <button key={f.cle} style={`--encre:var(--f${f.couleur})`} aria-pressed={S.famille === f.cle}
              onClick={() => {
                const actif = S.famille === f.cle
                app.setState({ famille: actif ? null : f.cle, sel: null }, () => { if (!actif) app.surface().voirFamille(f.membres) })
              }}>
              <i /><span>{f.nom.charAt(0) + f.nom.slice(1).toLowerCase()}</span><small>{f.membres.length}</small>
            </button>
          ))}
          {liste.length > VISIBLES && <button class="autres" onClick={() => setToutes(!toutes)}>{toutes ? 'Réduire' : `et ${liste.length - VISIBLES} autres familles`}</button>}
        </div>
      )}
    </>
  )
}
