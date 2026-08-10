import { EVENT_TYPES, ROLES, focusRef } from '../app.jsx'

export function EventPanel({ app }) {
  const S = app.state
  const d = S.draft

  const tf = EVENT_TYPES.filter(t => !d.type || t.toLowerCase().includes(d.type.toLowerCase())).slice(0, 6)
  const typeOk = EVENT_TYPES.includes((d.type || '').trim().toLowerCase())
  const badType = !!(d.type || '').trim() && !typeOk
  const pf = d.pq ? S.people.filter(p => p.name.toLowerCase().includes(d.pq.toLowerCase()) && !d.parts.some(x => x[0] === p.id)).slice(0, 5) : []
  const lf = d.place ? S.places.filter(p => p.name.toLowerCase().includes(d.place.toLowerCase()) && p.name.toLowerCase() !== d.place.toLowerCase()).slice(0, 4) : []
  const valid = !!(typeOk && d.parts.length)
  const pqt = (d.pq || '').trim()
  const canCreateP = !!pqt && !S.people.some(p => p.name.toLowerCase() === pqt.toLowerCase())
  const plt = (d.place || '').trim()
  const canCreateL = !!plt && !S.places.some(p => p.name.toLowerCase() === plt.toLowerCase())

  const addPart = (id) => app.setState(s => ({ draft: { ...s.draft, parts: s.draft.parts.concat([[id, 'sujet']]), pq: '' } }))
  const createAndAdd = () => { const id = app.createPerson(pqt); addPart(id) }

  return (
    <div onClick={() => app.setState({ panelOpen: false })} style="position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;justify-content:flex-end;z-index:50">
      <div onClick={(e) => e.stopPropagation()} style="width:min(460px,94vw);height:100%;background:var(--bg);border-left:1px solid var(--line);overflow-y:auto;animation:slide .16s ease-out">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)">
          <span style="font-size:13px">nouvel événement</span>
          <span onClick={() => app.setState({ panelOpen: false })} style="font-size:10px;color:var(--sub);cursor:pointer">esc</span>
        </div>

        <div style="padding:20px;display:flex;flex-direction:column;gap:22px">

          <div>
            <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">TYPE</div>
            <input ref={focusRef} value={d.type} onInput={(e) => app.setDraft('type', e.target.value)} placeholder="naissance, mariage, décès" style="width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px" />
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
              {tf.map(t => {
                const h = app.hl(t, d.type)
                return <span key={t} onClick={() => app.setDraft('type', t)} style="cursor:pointer;font-size:10px;padding:3px 8px;background:var(--subalt);color:var(--sub)">{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</span>
              })}
            </div>
            {badType && <div style="margin-top:8px;font-size:10px;color:var(--err);text-wrap:pretty">seuls naissance, mariage et décès sont créables pour l'instant</div>}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
            <div>
              <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">DATE</div>
              <input value={d.date} onInput={(e) => app.setDraft('date', e.target.value)} placeholder="AAAA-MM-JJ" style="width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px" />
            </div>
            <div>
              <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">LIEU</div>
              <input value={d.place} onInput={(e) => app.setDraft('place', e.target.value)} placeholder="ville" style="width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px" />
              {lf.map(l => {
                const h = app.hl(l.name, d.place)
                return <div key={l.id} data-row onClick={() => app.setDraft('place', l.name)} style="padding:5px 6px;font-size:11px;cursor:pointer">{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</div>
              })}
              {canCreateL && (
                <div data-row onClick={() => app.createPlace(plt)} style="display:flex;gap:7px;align-items:baseline;padding:6px;font-size:11px;cursor:pointer;color:var(--sub)">
                  <span style="color:var(--main)">+</span>
                  <span>créer le lieu «&nbsp;<span style="color:var(--text)">{plt}</span>&nbsp;»</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">TITRE</div>
            <input value={d.title} onInput={(e) => app.setDraft('title', e.target.value)} placeholder="intitulé de l'événement" style="width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px" />
          </div>

          <div>
            <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">PERSONNES RATTACHÉES</div>
            {d.parts.map((x, i) => {
              const open = S.roleOpen === i
              const rq = open ? (S.roleQ || '') : ''
              const sug = ROLES.filter(r => !rq || r.toLowerCase().includes(rq.toLowerCase()))
              const pick = (v) => app.setState(s => ({ roleOpen: null, roleQ: '', draft: { ...s.draft, parts: s.draft.parts.map((y, j) => j === i ? [y[0], v] : y) } }))
              const person = app.P(x[0]) || {}
              return (
                <div key={x[0]} data-row style="display:flex;align-items:center;gap:10px;padding:6px 6px">
                  <span style="width:22px;height:22px;background:var(--subalt);color:var(--sub);font-size:9px;display:flex;align-items:center;justify-content:center">{app.ini(person.name)}</span>
                  <span style="flex:1;font-size:12px">{person.name}</span>
                  <span style="position:relative;flex:0 0 84px">
                    <input
                      value={open ? rq : x[1]}
                      onInput={(e) => app.setState({ roleOpen: i, roleQ: e.target.value })}
                      onFocus={() => app.setState({ roleOpen: i, roleQ: '' })}
                      onBlur={() => app.setState({ roleOpen: null, roleQ: '' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); if (sug.length) pick(sug[0]) }
                        if (e.key === 'Escape') { e.stopPropagation(); app.setState({ roleOpen: null, roleQ: '' }) }
                      }}
                      placeholder="rôle"
                      style="width:84px;text-align:right;font-size:10px;color:var(--main);border-bottom:1px dotted var(--line);cursor:text"
                    />
                    {open && (
                      <span style="position:absolute;right:0;top:calc(100% + 4px);z-index:6;min-width:104px;background:var(--bg);border:1px solid var(--line);display:flex;flex-direction:column;animation:pop .1s ease-out">
                        {sug.map(r => {
                          const h = app.hl(r, rq)
                          return <span key={r} data-row onMouseDown={(e) => { e.preventDefault(); pick(r) }} style="padding:4px 9px;font-size:10px;cursor:pointer;text-align:right">{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</span>
                        })}
                      </span>
                    )}
                  </span>
                  <span data-act onClick={() => app.setState(s => ({ draft: { ...s.draft, parts: s.draft.parts.filter((y, j) => j !== i) } }))} style="opacity:0;font-size:10px;color:var(--err);cursor:pointer">retirer</span>
                </div>
              )
            })}
            <input
              value={d.pq}
              onInput={(e) => app.setDraft('pq', e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !pqt) return
                e.preventDefault()
                if (pf.length) addPart(pf[0].id)
                else if (canCreateP) createAndAdd()
              }}
              placeholder="chercher une personne…"
              style="width:100%;border-bottom:1px solid var(--line);padding:8px 0 6px;font-size:12px"
            />
            {pf.map(p => {
              const h = app.hl(p.name, d.pq)
              return (
                <div key={p.id} data-row onClick={() => addPart(p.id)} style="display:flex;align-items:center;gap:10px;padding:6px;cursor:pointer">
                  <span style="flex:1;font-size:12px">{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</span>
                  <span style="font-size:10px;color:var(--sub)">{app.life(p)}</span>
                </div>
              )
            })}
            {canCreateP && (
              <div data-row onClick={createAndAdd} style="display:flex;gap:9px;align-items:center;padding:7px 6px;cursor:pointer;border-top:1px dotted var(--line)">
                <span style="width:22px;height:22px;flex:0 0 22px;background:var(--subalt);color:var(--main);font-size:12px;display:flex;align-items:center;justify-content:center">+</span>
                <span style="flex:1;font-size:12px;color:var(--sub)">créer la personne «&nbsp;<span style="color:var(--text)">{pqt}</span>&nbsp;»</span>
                <span style="font-size:10px;color:var(--sub)">↵</span>
              </div>
            )}
          </div>

          <div>
            <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:7px">NOTE</div>
            <textarea value={d.note} onInput={(e) => app.setDraft('note', e.target.value)} rows="3" placeholder="contexte, source, archive…" style="width:100%;border:1px solid var(--line);padding:8px;font-size:12px;resize:vertical"></textarea>
          </div>

          <div style="display:flex;align-items:center;gap:18px;padding-top:4px">
            <span onClick={() => app.saveDraft()} data-active={valid ? '1' : null} style={`cursor:pointer;font-size:12px;padding:8px 16px;background:var(--subalt);color:${valid ? 'var(--main)' : 'var(--sub)'}`}>enregistrer</span>
            <span onClick={() => app.setState({ panelOpen: false })} style="cursor:pointer;font-size:11px;color:var(--sub)">annuler</span>
          </div>
        </div>
      </div>
    </div>
  )
}
