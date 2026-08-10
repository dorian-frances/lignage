import { focusRef } from '../app.jsx'

export function Palette({ app }) {
  const S = app.state
  const res = app.results(S.pq)
  return (
    <div onClick={() => app.setState({ paletteOpen: false })} style="position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding-top:14vh;z-index:40">
      <div onClick={(e) => e.stopPropagation()} style="width:min(640px,92vw);background:var(--bg);border:1px solid var(--line);animation:pop .12s ease-out">
        <div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)">
          <span style="color:var(--main)">&gt;</span>
          <input ref={focusRef} value={S.pq} onInput={(e) => app.setState({ pq: e.target.value, pIdx: 0 })} placeholder="personne, événement, lieu, commande…" style="width:100%;font-size:14px;color:var(--text)" />
        </div>
        <div style="max-height:46vh;overflow-y:auto;padding:6px 0">
          {res.map((r, i) => {
            const h = app.hl(r.label, S.pq)
            return (
              <div key={r.kind + r.label} data-row data-active={i === S.pIdx ? '1' : null} onClick={() => app.run(r)} onMouseEnter={() => app.setState({ pIdx: i })} style="display:flex;align-items:center;gap:12px;padding:8px 16px;cursor:pointer">
                <span style="font-size:10px;color:var(--main);flex:0 0 74px;letter-spacing:.06em">{r.kind}</span>
                <span style="flex:1;font-size:13px">{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</span>
                <span style="font-size:10px;color:var(--sub)">{r.sub}</span>
              </div>
            )
          })}
        </div>
        <div style="display:flex;gap:18px;padding:9px 16px;border-top:1px solid var(--line);font-size:10px;color:var(--sub)">
          <span>↑↓ naviguer</span><span>↵ ouvrir</span><span>esc fermer</span>
        </div>
      </div>
    </div>
  )
}
