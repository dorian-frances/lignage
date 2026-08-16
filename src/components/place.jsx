import { fmt } from '../util.js'
import { SectionLabel } from '../ui/atoms.jsx'
import { VoisinageBloc } from './voisinage.jsx'

export function PlaceView({ app }) {
  const S = app.state
  const l = app.L(S.sel.id) || S.places[0]
  if (!l) return <div style="padding:26px 32px;color:var(--sub);font-size:12px">aucun lieu</div>
  const events = S.events.filter(e => e.place === l.id).sort((a, b) => a.date < b.date ? -1 : 1)
  return (
    <div style="padding:26px 32px 80px;max-width:820px">
      <SectionLabel>LIEU</SectionLabel>
      <h1 style="margin:8px 0 0;font-size:26px;font-weight:500;letter-spacing:-.03em">{l.name}</h1>
      <div style="margin-top:6px;color:var(--sub);font-size:12px">{l.region}</div>
      <SectionLabel style="display:block;margin-top:26px;margin-bottom:8px">ÉVÉNEMENTS SUR PLACE</SectionLabel>
      {events.map(e => (
        <div key={e.id} data-row onClick={() => app.select('event', e.id)} style="display:grid;grid-template-columns:78px 1fr auto;gap:14px;padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line)">
          <span style="font-size:11px;color:var(--main)">{fmt(e.date)}</span>
          <span style="font-size:12px">{e.title}</span>
          <span style="font-size:10px;color:var(--sub)">{e.type}</span>
        </div>
      ))}

      <div style="margin-top:30px;max-width:520px">
        <VoisinageBloc app={app} depart={{ kind: 'place', id: l.id }} />
      </div>
    </div>
  )
}
