import { Component } from 'preact'
import { yr, dateLongue } from '../util.js'

const pct = (annee, debut, fin) => ((annee - debut) / (fin - debut)) * 100

// La frise en tiroir : qui vivait en même temps que qui. Elle partage la
// sélection avec le tableau, qui reste visible au-dessus.
export class Frise extends Component {
  shouldComponentUpdate() {
    const { app } = this.props, cle = [app.planFrise(), app.state.sel, app.disposition().familles]
    const change = !this._cle || cle.some((x, i) => x !== this._cle[i])
    this._cle = cle
    return change
  }
  render() { return dessiner(this.props.app) }
}

function dessiner(app) {
  const S = app.state
  const { couleurDe } = app.disposition().familles
  const f = app.planFrise()
  const x = (a) => pct(a, f.debut, f.fin)
  return (
    <section class="frise" aria-label="Frise des vies">
      <button class="fermer" onClick={() => app.faire('frise')} aria-label="Fermer la frise">×</button>
      {!f.lignes.length ? <p class="discret">La frise se dessine à partir des naissances et des décès.</p> : (
        <div class="lignes">
          <div class="annees"><span />
            <div>{f.graduations.map(a => <span key={a} style={`left:${x(a)}%`}>{a}</span>)}</div>
          </div>
          {f.lignes.map(l => (
            <button key={l.id} class="ligne" style={`--encre:${couleurDe[l.id] ? `var(--f${couleurDe[l.id]})` : 'var(--neutre)'}`}
              data-choisi={S.sel && S.sel.kind === 'person' && S.sel.id === l.id ? '1' : null} onClick={() => app.choisir('person', l.id)}>
              <span>{l.name}</span>
              <div>
                {f.graduations.map(a => <u key={a} style={`left:${x(a)}%`} />)}
                <i data-fin={l.etat} title={`${yr(l.dateDebut)} – ${l.etat === 'vivant' ? 'aujourd’hui' : l.etat === 'inconnu' ? 'fin inconnue' : yr(l.dateFin)}`}
                  style={`left:${x(l.debut)}%;width:${Math.max(x(l.fin) - x(l.debut), 0.4)}%`} />
                {l.evenements.map(e => <b key={e.id} title={`${e.title}, ${dateLongue(e.date)}`} style={`left:${x(e.annee)}%`} />)}
              </div>
            </button>
          ))}
          {f.sansDate.length > 0 && (
            <p class="discret">Sans date : {f.sansDate.map((p, i) => <>{i > 0 && ', '}<button class="lien" onClick={() => app.choisir('person', p.id)}>{p.name}</button></>)}.</p>
          )}
        </div>
      )}
    </section>
  )
}
