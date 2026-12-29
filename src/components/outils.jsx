import { RACCOURCIS } from '../raccourcis.js'
import { Signe } from './signes.jsx'

const BOUTONS = [['naissance', 'Naissance'], ['enfant', 'Enfant'], ['parents', 'Parents'], ['mariage', 'Mariage'], ['décès', 'Décès'], null, ['carte', 'Carte'], ['frise', 'Frise'], ['chercher', 'Chercher']]

export function Outils({ app }) {
  const S = app.state
  const personne = S.sel && S.sel.kind === 'person'
  return (
    <nav class="outils" aria-label="Outils">
      {BOUTONS.map((b, i) => b ? (
        <button key={b[0]} onClick={() => app.faire(b[0])} disabled={!personne && (b[0] === 'enfant' || b[0] === 'parents')}
          aria-pressed={b[0] === 'frise' || b[0] === 'carte' ? S[b[0]] : undefined} title={RACCOURCIS[b[0]].texte}>
          <Signe nom={b[0]} />
          <span>{b[1]}</span>
          <kbd>{b[0] === 'chercher' ? '/' : RACCOURCIS[b[0]].affiche}</kbd>
        </button>
      ) : <hr key={i} />)}
    </nav>
  )
}
