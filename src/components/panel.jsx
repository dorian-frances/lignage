import { EVENT_TYPES, ROLES, life, focusRef } from '../util.js'
import { Avatar, Act, Hl, SectionLabel } from '../ui/atoms.jsx'
import { LabeledInput, DashedAction } from '../ui/molecules.jsx'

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

  const addPart = (id) => app.addDraftPart(id)
  const createAndAdd = () => { const id = app.createPerson(pqt); addPart(id) }

  // Un événement dont les rôles ne sont pas ceux attendus n'apparaîtra nulle
  // part dans l'arbre : on le signale avant l'enregistrement.
  const roles = d.parts.map(p => p[1])
  const t = (d.type || '').trim().toLowerCase()
  const relie = t === 'naissance'
    ? roles.includes('enfant') && (roles.includes('père') || roles.includes('mère'))
    : t === 'mariage'
      ? roles.filter(r => r === 'époux' || r === 'épouse').length >= 2
      : true
  const manque = t === 'naissance'
    ? 'les rôles « enfant » et « père » ou « mère »'
    : 'deux personnes avec les rôles « époux » et « épouse »'

  return (
    <div onClick={() => app.setState({ panelOpen: false })} style="position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;justify-content:flex-end;z-index:50">
      <div onClick={(e) => e.stopPropagation()} style="width:min(460px,94vw);height:100%;background:var(--bg);border-left:1px solid var(--line);overflow-y:auto;animation:slide .16s ease-out">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)">
          <span style="font-size:13px">nouvel événement</span>
          <span onClick={() => app.setState({ panelOpen: false })} style="font-size:10px;color:var(--sub);cursor:pointer">esc</span>
        </div>

        <div style="padding:20px;display:flex;flex-direction:column;gap:22px">

          <LabeledInput label="TYPE" inputRef={focusRef} value={d.type} onInput={(e) => app.setDraftType(e.target.value)} placeholder="naissance, mariage, décès">
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
              {tf.map(t => (
                <span key={t} onClick={() => app.setDraftType(t)} style="cursor:pointer;font-size:10px;padding:3px 8px;background:var(--subalt);color:var(--sub)"><Hl text={t} q={d.type} /></span>
              ))}
            </div>
            {badType && <div style="margin-top:8px;font-size:10px;color:var(--err);text-wrap:pretty">seuls naissance, mariage et décès sont créables pour l'instant</div>}
          </LabeledInput>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
            <LabeledInput label="DATE" value={d.date} onInput={(e) => app.setDraft('date', e.target.value)} placeholder="AAAA-MM-JJ" />
            <LabeledInput label="LIEU" value={d.place} onInput={(e) => app.setDraft('place', e.target.value)} placeholder="ville">
              {lf.map(l => (
                <div key={l.id} data-row onClick={() => app.setDraft('place', l.name)} style="padding:5px 6px;font-size:11px;cursor:pointer"><Hl text={l.name} q={d.place} /></div>
              ))}
              {canCreateL && (
                <div data-row onClick={() => app.createPlace(plt)} style="display:flex;gap:7px;align-items:baseline;padding:6px;font-size:11px;cursor:pointer;color:var(--sub)">
                  <span style="color:var(--main)">+</span>
                  <span>créer le lieu «&nbsp;<span style="color:var(--text)">{plt}</span>&nbsp;»</span>
                </div>
              )}
            </LabeledInput>
          </div>

          <LabeledInput label="TITRE" value={d.title} onInput={(e) => app.setDraft('title', e.target.value)} placeholder="intitulé de l'événement" />

          <div>
            <SectionLabel style="display:block;margin-bottom:7px">PERSONNES RATTACHÉES</SectionLabel>
            {d.parts.map((x, i) => {
              const open = S.roleOpen === i
              const rq = open ? (S.roleQ || '') : ''
              const sug = ROLES.filter(r => !rq || r.toLowerCase().includes(rq.toLowerCase()))
              const pick = (v) => app.setState(s => ({ roleOpen: null, roleQ: '', draft: { ...s.draft, parts: s.draft.parts.map((y, j) => j === i ? [y[0], v] : y) } }))
              const person = app.P(x[0]) || {}
              return (
                <div key={x[0]} data-row style="display:flex;align-items:center;gap:10px;padding:6px 6px">
                  <Avatar name={person.name} size={22} />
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
                        {sug.map(r => (
                          <span key={r} data-row onMouseDown={(e) => { e.preventDefault(); pick(r) }} style="padding:4px 9px;font-size:10px;cursor:pointer;text-align:right"><Hl text={r} q={rq} /></span>
                        ))}
                      </span>
                    )}
                  </span>
                  <Act onClick={() => app.setState(s => ({ draft: { ...s.draft, parts: s.draft.parts.filter((y, j) => j !== i) } }))} style="color:var(--err);cursor:pointer">retirer</Act>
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
            {pf.map(p => (
              <div key={p.id} data-row onClick={() => addPart(p.id)} style="display:flex;align-items:center;gap:10px;padding:6px;cursor:pointer">
                <span style="flex:1;font-size:12px"><Hl text={p.name} q={d.pq} /></span>
                <span style="font-size:10px;color:var(--sub)">{life(p)}</span>
              </div>
            ))}
            {canCreateP && (
              <DashedAction onClick={createAndAdd} style="border:none;border-top:1px dotted var(--line);padding:7px 6px;font-size:12px">
                créer la personne «&nbsp;<span style="color:var(--text)">{pqt}</span>&nbsp;» <span style="float:right;font-size:10px">↵</span>
              </DashedAction>
            )}
          </div>

          <div>
            <SectionLabel style="display:block;margin-bottom:7px">NOTE</SectionLabel>
            <textarea value={d.note} onInput={(e) => app.setDraft('note', e.target.value)} rows="3" placeholder="contexte, source, archive…" style="width:100%;border:1px solid var(--line);padding:8px;font-size:12px;resize:vertical"></textarea>
          </div>

          {typeOk && d.parts.length > 0 && !relie && (
            <div style="font-size:10px;color:var(--err);text-wrap:pretty;margin-top:-8px">
              en l'état, cet événement n'apparaîtra pas dans l'arbre — il lui faut {manque}
            </div>
          )}

          <div style="display:flex;align-items:center;gap:18px;padding-top:4px">
            <span onClick={() => app.saveDraft()} data-active={valid ? '1' : null} style={`cursor:pointer;font-size:12px;padding:8px 16px;background:var(--subalt);color:${valid ? 'var(--main)' : 'var(--sub)'}`}>enregistrer</span>
            <span onClick={() => app.setState({ panelOpen: false })} style="cursor:pointer;font-size:11px;color:var(--sub)">annuler</span>
          </div>
        </div>
      </div>
    </div>
  )
}
