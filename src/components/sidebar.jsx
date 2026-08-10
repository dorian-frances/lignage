export function Sidebar({ app }) {
  const S = app.state
  const q = S.query.toLowerCase()
  const mk = (t) => !q || (t || '').toLowerCase().includes(q)

  const people = S.people.filter(p => mk(p.name))
  const events = S.events.slice().sort((a, b) => a.date < b.date ? -1 : 1).filter(e => mk(e.title) || mk(e.type))
  const places = S.places.filter(p => mk(p.name))

  const askDel = (id) => (e) => { e.stopPropagation(); app.setState({ confirmDel: id }) }

  return (
    <aside style="border-right:1px solid var(--line);display:flex;flex-direction:column;overflow:hidden">
      <div style="padding:12px 14px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px">
        <span style="color:var(--main);font-size:12px">/</span>
        <input value={S.query} onInput={(e) => app.setState({ query: e.target.value })} placeholder="filtrer les entités" style="width:100%;font-size:12px;color:var(--text)" />
      </div>
      <div style="overflow-y:auto;padding-bottom:24px">

        {S.people.length === 0 && (
          <div data-row onClick={() => app.importSeed()} style="margin:14px;padding:12px;border:1px dashed var(--line);cursor:pointer;font-size:11px;color:var(--sub);text-wrap:pretty">
            <span style="color:var(--main)">+ </span>base vide — importer le jeu de démonstration (famille Vasseur)
          </div>
        )}

        <div style="display:flex;align-items:baseline;justify-content:space-between;padding:14px 14px 6px">
          <span style="font-size:10px;letter-spacing:.14em;color:var(--sub)">PERSONNES</span>
          <span style="font-size:10px;color:var(--sub)">{S.people.length}</span>
        </div>
        {people.map(p => (
          <div key={p.id} data-row data-sel={S.sel.kind === 'person' && S.sel.id === p.id ? '1' : null} onClick={() => app.select('person', p.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <span style="width:20px;height:20px;flex:0 0 20px;background:var(--subalt);color:var(--sub);font-size:9px;display:flex;align-items:center;justify-content:center">{app.ini(p.name)}</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px">{p.name}</span>
            {S.confirmDel !== p.id ? (
              <span data-act style="opacity:0;display:flex;gap:8px;align-items:center">
                <span style="font-size:10px;color:var(--sub)">{app.life(p)}</span>
                <span onClick={askDel(p.id)} title="supprimer" style="font-size:11px;color:var(--sub);cursor:pointer">×</span>
              </span>
            ) : (
              <span style="display:flex;gap:8px;align-items:center">
                <span onClick={(e) => { e.stopPropagation(); app.delPerson(p.id) }} style="font-size:10px;color:var(--err);cursor:pointer">supprimer</span>
                <span onClick={(e) => { e.stopPropagation(); app.setState({ confirmDel: null }) }} style="font-size:10px;color:var(--sub);cursor:pointer">annuler</span>
              </span>
            )}
          </div>
        ))}

        <div style="display:flex;align-items:baseline;justify-content:space-between;padding:18px 14px 6px">
          <span style="font-size:10px;letter-spacing:.14em;color:var(--sub)">ÉVÉNEMENTS</span>
          <span style="font-size:10px;color:var(--sub)">{S.events.length}</span>
        </div>
        {events.map(e => (
          <div key={e.id} data-row data-sel={S.sel.kind === 'event' && S.sel.id === e.id ? '1' : null} onClick={() => app.select('event', e.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <span style="font-size:10px;color:var(--main);flex:0 0 62px">{app.fmt(e.date)}</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px">{e.title}</span>
            <span data-act style="opacity:0;font-size:10px;color:var(--sub)">{e.type}</span>
          </div>
        ))}

        <div style="display:flex;align-items:baseline;justify-content:space-between;padding:18px 14px 6px">
          <span style="font-size:10px;letter-spacing:.14em;color:var(--sub)">LIEUX</span>
          <span style="font-size:10px;color:var(--sub)">{S.places.length}</span>
        </div>
        {places.map(l => (
          <div key={l.id} data-row data-sel={S.sel.kind === 'place' && S.sel.id === l.id ? '1' : null} onClick={() => app.select('place', l.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <span style="color:var(--sub);font-size:11px">◻</span>
            <span style="flex:1;font-size:12px">{l.name}</span>
            <span data-act style="opacity:0;font-size:10px;color:var(--sub)">{S.events.filter(e => e.place === l.id).length}</span>
          </div>
        ))}
      </div>
    </aside>
  )
}
