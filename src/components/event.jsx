export function EventView({ app }) {
  const S = app.state
  const e = S.events.find(x => x.id === S.sel.id) || S.events[0]
  if (!e) return <div style="padding:26px 32px;color:var(--sub);font-size:12px">aucun événement</div>
  return (
    <div style="padding:26px 32px 80px;max-width:820px">
      <div style="font-size:10px;letter-spacing:.14em;color:var(--sub)">ÉVÉNEMENT · {e.type}</div>
      <h1 style="margin:8px 0 0;font-size:26px;font-weight:500;letter-spacing:-.03em">{e.title}</h1>
      <div style="margin-top:6px;color:var(--main);font-size:12px">{app.fmt(e.date)}<span style="color:var(--sub)"> · {(app.L(e.place) || {}).name || 'lieu inconnu'}</span></div>
      <div style="margin-top:26px;font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:8px">PERSONNES RATTACHÉES</div>
      {e.parts.map(x => (
        <div key={x[0]} data-row onClick={() => app.select('person', x[0])} style="display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line)">
          <span style="width:22px;height:22px;background:var(--subalt);color:var(--sub);font-size:9px;display:flex;align-items:center;justify-content:center">{app.ini((app.P(x[0]) || {}).name)}</span>
          <span style="flex:1;font-size:12px">{(app.P(x[0]) || {}).name}</span>
          <span style="font-size:10px;color:var(--main);letter-spacing:.06em">{x[1]}</span>
        </div>
      ))}
      <div style="margin-top:26px;font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:8px">NOTE</div>
      <p style="margin:0;color:var(--text);font-size:13px;max-width:62ch;text-wrap:pretty">{e.note || "Aucune note pour l'instant."}</p>
      <div style="margin-top:24px;font-size:11px;color:var(--sub)">source · {e.source || '—'}</div>
    </div>
  )
}
