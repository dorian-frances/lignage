import { SectionLabel } from '../ui/atoms.jsx'

// Les erreurs d'abord : ce sont des contradictions, quand les doutes ne sont
// que des invraisemblances qui peuvent être authentiques.
const ORDRE = { erreur: 0, doute: 1 }

export function CoherenceView({ app }) {
  const liste = app.anomalies().slice().sort((a, b) => ORDRE[a.gravite] - ORDRE[b.gravite])
  const erreurs = liste.filter(a => a.gravite === 'erreur').length

  return (
    <div style="padding:26px 32px 80px;max-width:900px">
      <div style="display:flex;align-items:baseline;gap:14px;margin-bottom:6px">
        <h1 style="margin:0;font-size:24px;font-weight:500;letter-spacing:-.02em">cohérence</h1>
        <span style="font-size:11px;color:var(--sub)">contradictions décelables entre les dates et les liens</span>
      </div>

      {!liste.length ? (
        <div style="margin-top:30px;font-size:12px;color:var(--sub)">
          <span style="color:var(--main)">✓</span> aucune incohérence détectée
        </div>
      ) : (
        <>
          <div style="margin-top:4px;font-size:11px;color:var(--sub)">
            {erreurs} erreur{erreurs > 1 ? 's' : ''} · {liste.length - erreurs} à vérifier
          </div>
          <SectionLabel style="display:block;margin:26px 0 8px">À CORRIGER</SectionLabel>
          {liste.map((a, i) => (
            <div
              key={a.code + i}
              data-row
              onClick={() => a.eventId ? app.select('event', a.eventId) : app.select('person', a.personId)}
              style={`display:flex;align-items:baseline;gap:12px;padding:10px;cursor:pointer;border-left:2px solid ${a.gravite === 'erreur' ? 'var(--err)' : 'var(--line)'}`}
            >
              <span style={`font-size:10px;letter-spacing:.06em;flex:0 0 62px;color:${a.gravite === 'erreur' ? 'var(--err)' : 'var(--sub)'}`}>
                {a.gravite === 'erreur' ? 'erreur' : 'doute'}
              </span>
              <span style="flex:1;font-size:12px;text-wrap:pretty">{a.message}</span>
              <span style="font-size:10px;color:var(--sub)">{a.eventId ? "l'événement" : 'la fiche'} →</span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
