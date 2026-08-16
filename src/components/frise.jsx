import { layoutFrise } from '../frise.js'
import { fmt, yr } from '../util.js'
import { SectionLabel } from '../ui/atoms.jsx'

const H_LIGNE = 26
const COL_NOM = 168

// Positions en pourcentage : la frise épouse la largeur disponible plutôt que
// d'imposer la sienne, contrairement à l'arbre dont les cartes ont une taille
// fixe.
const pct = (annee, debut, fin) => ((annee - debut) / (fin - debut)) * 100

export function FriseView({ app }) {
  const S = app.state
  const f = layoutFrise(S.people, S.events, { vitals: app.vitals() })

  if (!f.lignes.length) {
    return (
      <div style="padding:26px 32px;color:var(--sub);font-size:12px">
        aucune date pour l'instant — la frise se dessine à partir des naissances et des décès
      </div>
    )
  }

  const x = (a) => pct(a, f.debut, f.fin)
  const auj = f.maintenant >= f.debut && f.maintenant <= f.fin ? x(f.maintenant) : null

  return (
    <div style="padding:26px 32px 60px">
      <div style="display:flex;align-items:baseline;gap:14px;margin-bottom:6px">
        <h1 style="margin:0;font-size:24px;font-weight:500;letter-spacing:-.02em">frise</h1>
        <span style="font-size:11px;color:var(--sub)">
          {Math.round(f.debut)} – {Math.round(f.fin)} · une vie, une barre
        </span>
      </div>

      <div style="margin-top:26px;position:relative">
        {/* Les graduations traversent toute la hauteur : ce sont elles qui
            permettent de lire d'un coup qui vivait en même temps. */}
        <div style={`position:absolute;left:${COL_NOM}px;right:0;top:18px;bottom:0;pointer-events:none`}>
          {f.graduations.map(a => (
            <div key={a} style={`position:absolute;left:${x(a)}%;top:0;bottom:0;width:1px;background:var(--line)`}></div>
          ))}
          {auj != null && (
            <div title="aujourd'hui" style={`position:absolute;left:${auj}%;top:0;bottom:0;width:1px;background:var(--main);opacity:.45`}></div>
          )}
        </div>

        <div style={`position:relative;height:18px;margin-left:${COL_NOM}px`}>
          {f.graduations.map(a => (
            <span key={a} style={`position:absolute;left:${x(a)}%;transform:translateX(-50%);font-size:10px;color:var(--sub)`}>{a}</span>
          ))}
        </div>

        {f.lignes.map(l => {
          const gauche = x(l.debut)
          const largeur = Math.max(x(l.fin) - gauche, 0.4)
          const selected = S.sel.kind === 'person' && S.sel.id === l.id
          return (
            <div
              key={l.id}
              data-row
              data-active={selected ? '1' : null}
              onClick={() => app.select('person', l.id)}
              style={`position:relative;height:${H_LIGNE}px;display:flex;align-items:center;cursor:pointer`}
            >
              <span style={`flex:0 0 ${COL_NOM}px;padding-right:12px;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${selected ? 'var(--main)' : 'var(--text)'}`}>
                {l.name}
              </span>
              <span style="position:relative;flex:1;height:100%">
                <span
                  title={`${yr(l.dateDebut)} – ${l.etat === 'vivant' ? "aujourd'hui" : l.etat === 'inconnu' ? 'fin inconnue' : yr(l.dateFin)}`}
                  style={`position:absolute;left:${gauche}%;width:${largeur}%;top:9px;height:8px;background:${selected ? 'var(--main)' : 'var(--sub)'};opacity:${selected ? 1 : .55}${l.etat === 'inconnu' ? ';mask-image:linear-gradient(to right,#000 60%,transparent);-webkit-mask-image:linear-gradient(to right,#000 60%,transparent)' : ''}`}
                ></span>
                {l.evenements.map(e => (
                  <span
                    key={e.id}
                    title={`${e.title} · ${fmt(e.date)}`}
                    style={`position:absolute;left:${x(e.annee)}%;top:6px;width:2px;height:14px;transform:translateX(-1px);background:${e.type === 'décès' ? 'var(--err)' : 'var(--main)'}`}
                  ></span>
                ))}
              </span>
            </div>
          )
        })}
      </div>

      {f.sansDate.length > 0 && (
        <div style="margin-top:30px">
          <SectionLabel style="display:block;margin-bottom:8px">SANS DATE CONNUE</SectionLabel>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            {f.sansDate.map(p => (
              <span key={p.id} data-row onClick={() => app.select('person', p.id)} style="font-size:11px;color:var(--sub);background:var(--subalt);padding:3px 8px;cursor:pointer">{p.name}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
