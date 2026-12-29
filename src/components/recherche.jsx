import { useState, useRef, useEffect } from 'preact/hooks'
import { focusRef, hl } from '../util.js'
import { Signe } from './signes.jsx'

export function Recherche({ app }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const actif = useRef()
  const res = app.resultats(q)
  useEffect(() => { if (actif.current) actif.current.scrollIntoView({ block: 'nearest' }) }, [i, q])
  const fermer = () => app.setState({ calque: null })
  let genre = null
  return (
    <div class="voile" onClick={fermer}>
      <div class="feuille recherche" role="dialog" aria-label="Recherche" onClick={(e) => e.stopPropagation()}>
        <input ref={focusRef} value={q} placeholder="Une personne, un lieu, un événement, une commande" aria-label="Chercher"
          onInput={(e) => { setQ(e.target.value); setI(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % Math.max(res.length, 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + res.length) % Math.max(res.length, 1)) }
            if (e.key === 'Enter' && res[i]) { e.preventDefault(); e.stopPropagation(); res[i].faire() }
          }} />
        <div class="resultats">
          {res.map((r, k) => {
            const titre = r.genre !== genre && <h3>{genre = r.genre}</h3>
            const h = hl(r.texte, q.trim())
            return (
              <div key={r.genre + r.cle}>
                {titre}
                <button class="rang" ref={k === i ? actif : null} data-actif={k === i ? '1' : null} onMouseMove={() => { if (i !== k) setI(k) }} onClick={r.faire}>
                  {r.signe ? <Signe nom={r.signe} taille={18} /> : <i style={r.couleur ? `--encre:var(--f${r.couleur})` : null} data-rien={r.genre === 'Personnes' ? null : '1'} />}
                  <span>{h.a}<mark>{h.b}</mark>{h.c}</span>
                  {r.detail && <small>{r.detail}</small>}
                  {r.touche && <kbd>{r.touche}</kbd>}
                </button>
              </div>
            )
          })}
          {!res.length && <p class="discret">Rien à ce nom.</p>}
        </div>
      </div>
    </div>
  )
}
