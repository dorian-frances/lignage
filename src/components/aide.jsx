import { GROUPES, RACCOURCIS } from '../raccourcis.js'

export function Aide({ app }) {
  return (
    <div class="voile" onClick={() => app.setState({ calque: null })}>
      <div class="feuille aide" role="dialog" aria-label="Raccourcis" onClick={(e) => e.stopPropagation()}>
        <button class="fermer" onClick={() => app.setState({ calque: null })} aria-label="Fermer">×</button>
        <h2>Tout se fait au clavier</h2>
        <div class="groupes">
          {GROUPES.map(g => (
            <section key={g.titre}>
              <h3>{g.titre}</h3>
              {g.cles.map(c => <div key={c}><span>{RACCOURCIS[c].texte}</span><kbd>{RACCOURCIS[c].affiche}</kbd></div>)}
            </section>
          ))}
          <section>
            <h3>À la souris</h3>
            <div><span>Déplacer le tableau</span><em>glisser, deux doigts</em></div>
            <div><span>Zoomer</span><em>pincer, ⌘ molette</em></div>
            <div><span>Ouvrir un événement</span><em>cliquer un trait</em></div>
            <div><span>Voir une vie sur la carte</span><em>cliquer un trajet</em></div>
            <div><span>Renommer</span><em>double-clic</em></div>
          </section>
        </div>
      </div>
    </div>
  )
}
