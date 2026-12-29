import { useState, useEffect } from 'preact/hooks'
import { chercherLieu } from '../db.js'
import { paysFrequents } from '../migrations.js'

const habitants = (n) => `${n.toLocaleString('fr')} hab.`

// Propose où se trouve un lieu, d'après le répertoire local de villes. Un hameau
// n'y est pas : on le montre alors soi-même sur la carte.
export function Situer({ app, lieu, apres }) {
  const [trouves, setTrouves] = useState(null)
  useEffect(() => {
    let actuel = true
    chercherLieu(lieu.name, paysFrequents(app.state.places)).then(r => actuel && setTrouves(r), () => actuel && setTrouves([]))
    return () => { actuel = false }
  }, [lieu.name])
  if (!trouves) return null
  const placer = (c) => { app.situerLieu(lieu.id, c); if (apres) apres() }
  return (
    <div class="situer">
      <p class="discret">{trouves.length ? `Où est ${lieu.name} ?` : `${lieu.name} n’est pas dans le répertoire des villes.`}</p>
      {trouves.map(c => (
        <button key={c.lat + ',' + c.lon} class="rang" onClick={() => placer(c)}>
          <span>{c.name}, {c.region}</span><small>{habitants(c.habitants)}</small>
        </button>
      ))}
      <button class="ajouter" onClick={() => app.setState({ carte: true, frise: false, pointage: lieu.id })}>Le montrer sur la carte</button>
    </div>
  )
}
