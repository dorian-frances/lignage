import { useState } from 'preact/hooks'
import { EVENT_TYPES, ROLES, life, focusRef, eventLinks, missingRolesHint, maskDate } from '../util.js'
import { Avatar, Act, Hl, SectionLabel } from '../ui/atoms.jsx'
import { LabeledInput, DashedAction } from '../ui/molecules.jsx'

// Navigation clavier commune à toutes les listes de suggestions : ↑ ↓ pour
// parcourir, ↵ pour choisir l'option surlignée, échap pour refermer.
function navKeys(opts, idx, setIdx, onEscape) {
  return (e) => {
    if (e.key === 'Escape' && onEscape) { e.stopPropagation(); onEscape(); return }
    if (!opts.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((idx + 1) % opts.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((idx - 1 + opts.length) % opts.length) }
    else if (e.key === 'Enter') { e.preventDefault(); opts[Math.min(idx, opts.length - 1)].run() }
  }
}

export function EventPanel({ app }) {
  const S = app.state
  const d = S.draft

  const [typeIdx, setTypeIdx] = useState(0)
  const [placeIdx, setPlaceIdx] = useState(0)
  const [personIdx, setPersonIdx] = useState(0)
  const [roleIdx, setRoleIdx] = useState(0)

  const typeOk = EVENT_TYPES.includes((d.type || '').trim().toLowerCase())
  const badType = !!(d.type || '').trim() && !typeOk
  const valid = !!(typeOk && d.parts.length)
  const pqt = (d.pq || '').trim()
  const plt = (d.place || '').trim()
  const canCreateP = !!pqt && !S.people.some(p => p.name.toLowerCase() === pqt.toLowerCase())
  const canCreateL = !!plt && !S.places.some(p => p.name.toLowerCase() === plt.toLowerCase())

  const addPart = (id) => app.addDraftPart(id)
  const createAndAdd = () => { const id = app.createPerson(pqt); addPart(id) }

  // Chaque liste mêle les correspondances et, en dernière position, la création
  // — pour qu'elle soit atteignable à la flèche comme le reste.
  const typeOpts = EVENT_TYPES
    .filter(t => !d.type || t.toLowerCase().includes(d.type.toLowerCase()))
    .map(t => ({ key: t, label: t, run: () => { app.setDraftType(t); setTypeIdx(0) } }))

  const placeOpts = [
    ...S.places
      .filter(p => plt && p.name.toLowerCase().includes(plt.toLowerCase()) && p.name.toLowerCase() !== plt.toLowerCase())
      .slice(0, 4)
      .map(l => ({ key: l.id, label: l.name, run: () => { app.setDraft('place', l.name); setPlaceIdx(0) } })),
    ...(canCreateL ? [{ key: '+', label: plt, create: true, run: () => { app.createPlace(plt); setPlaceIdx(0) } }] : [])
  ]

  const personOpts = [
    ...S.people
      .filter(p => pqt && p.name.toLowerCase().includes(pqt.toLowerCase()) && !d.parts.some(x => x[0] === p.id))
      .slice(0, 5)
      .map(p => ({ key: p.id, label: p.name, sub: life(app.dated(p)), run: () => { addPart(p.id); setPersonIdx(0) } })),
    ...(canCreateP ? [{ key: '+', label: pqt, create: true, run: () => { createAndAdd(); setPersonIdx(0) } }] : [])
  ]

  // Un événement dont les rôles ne sont pas ceux attendus n'apparaîtra nulle
  // part dans l'arbre : on le signale avant l'enregistrement.
  const relie = eventLinks(d.type, d.parts.map(p => p[1]))
  const manque = missingRolesHint(d.type)

  return (
    <div onClick={() => app.setState({ panelOpen: false })} style="position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;justify-content:flex-end;z-index:50">
      <div onClick={(e) => e.stopPropagation()} style="width:min(460px,94vw);height:100%;background:var(--bg);border-left:1px solid var(--line);overflow-y:auto;animation:slide .16s ease-out">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)">
          <span style="font-size:13px">{d.id ? "modifier l'événement" : 'nouvel événement'}</span>
          <span onClick={() => app.setState({ panelOpen: false })} style="font-size:10px;color:var(--sub);cursor:pointer">esc</span>
        </div>

        <div style="padding:20px;display:flex;flex-direction:column;gap:22px">

          <LabeledInput
            label="TYPE"
            inputRef={focusRef}
            value={d.type}
            onInput={(e) => { app.setDraftType(e.target.value); setTypeIdx(0) }}
            onKeyDown={navKeys(typeOpts, typeIdx, setTypeIdx)}
            placeholder="naissance, mariage, décès"
          >
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
              {typeOpts.map((o, i) => (
                <span key={o.key} data-active={i === typeIdx ? '1' : null} onClick={o.run} style="cursor:pointer;font-size:10px;padding:3px 8px;background:var(--subalt);color:var(--sub)">
                  <Hl text={o.label} q={d.type} />
                </span>
              ))}
            </div>
            {badType && <div style="margin-top:8px;font-size:10px;color:var(--err);text-wrap:pretty">seuls naissance, mariage et décès sont créables pour l'instant</div>}
          </LabeledInput>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
            <LabeledInput
              label="DATE"
              value={d.date}
              onInput={(e) => app.setDraft('date', maskDate(e.target.value))}
              placeholder="AAAA-MM-JJ"
              inputMode="numeric"
            />
            <LabeledInput
              label="LIEU"
              value={d.place}
              onInput={(e) => { app.setDraft('place', e.target.value); setPlaceIdx(0) }}
              onKeyDown={navKeys(placeOpts, placeIdx, setPlaceIdx)}
              placeholder="ville"
            >
              {placeOpts.map((o, i) => (
                o.create ? (
                  <div key={o.key} data-row data-active={i === placeIdx ? '1' : null} onClick={o.run} style="display:flex;gap:7px;align-items:baseline;padding:6px;font-size:11px;cursor:pointer;color:var(--sub)">
                    <span style="color:var(--main)">+</span>
                    <span>créer le lieu «&nbsp;<span style="color:var(--text)">{o.label}</span>&nbsp;»</span>
                  </div>
                ) : (
                  <div key={o.key} data-row data-active={i === placeIdx ? '1' : null} onClick={o.run} style="padding:5px 6px;font-size:11px;cursor:pointer">
                    <Hl text={o.label} q={d.place} />
                  </div>
                )
              ))}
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
              const roleOpts = sug.map(r => ({ key: r, label: r, run: () => { pick(r); setRoleIdx(0) } }))
              const person = app.P(x[0]) || {}
              return (
                <div key={x[0]} data-row style="display:flex;align-items:center;gap:10px;padding:6px 6px">
                  <Avatar name={person.name} size={22} />
                  <span style="flex:1;font-size:12px">{person.name}</span>
                  <span style="position:relative;flex:0 0 84px">
                    <input
                      value={open ? rq : x[1]}
                      onInput={(e) => { app.setState({ roleOpen: i, roleQ: e.target.value }); setRoleIdx(0) }}
                      onFocus={() => { app.setState({ roleOpen: i, roleQ: '' }); setRoleIdx(0) }}
                      onBlur={() => app.setState({ roleOpen: null, roleQ: '' })}
                      onKeyDown={navKeys(roleOpts, roleIdx, setRoleIdx, () => app.setState({ roleOpen: null, roleQ: '' }))}
                      placeholder="rôle"
                      style="width:84px;text-align:right;font-size:10px;color:var(--main);border-bottom:1px dotted var(--line);cursor:text"
                    />
                    {open && (
                      <span style="position:absolute;right:0;top:calc(100% + 4px);z-index:6;min-width:104px;background:var(--bg);border:1px solid var(--line);display:flex;flex-direction:column;animation:pop .1s ease-out">
                        {roleOpts.map((o, j) => (
                          <span key={o.key} data-row data-active={j === roleIdx ? '1' : null} onMouseDown={(e) => { e.preventDefault(); o.run() }} style="padding:4px 9px;font-size:10px;cursor:pointer;text-align:right">
                            <Hl text={o.label} q={rq} />
                          </span>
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
              onInput={(e) => { app.setDraft('pq', e.target.value); setPersonIdx(0) }}
              onKeyDown={navKeys(personOpts, personIdx, setPersonIdx)}
              placeholder="chercher une personne…"
              style="width:100%;border-bottom:1px solid var(--line);padding:8px 0 6px;font-size:12px"
            />
            {personOpts.map((o, i) => (
              o.create ? (
                <div key={o.key} data-row data-active={i === personIdx ? '1' : null} onClick={o.run} style="display:flex;gap:9px;align-items:center;padding:7px 6px;cursor:pointer;border-top:1px dotted var(--line)">
                  <span style="width:22px;height:22px;flex:0 0 22px;background:var(--subalt);color:var(--main);font-size:12px;display:flex;align-items:center;justify-content:center">+</span>
                  <span style="flex:1;font-size:12px;color:var(--sub)">créer la personne «&nbsp;<span style="color:var(--text)">{o.label}</span>&nbsp;»</span>
                  <span style="font-size:10px;color:var(--sub)">↵</span>
                </div>
              ) : (
                <div key={o.key} data-row data-active={i === personIdx ? '1' : null} onClick={o.run} style="display:flex;align-items:center;gap:10px;padding:6px;cursor:pointer">
                  <span style="flex:1;font-size:12px"><Hl text={o.label} q={d.pq} /></span>
                  <span style="font-size:10px;color:var(--sub)">{o.sub}</span>
                </div>
              )
            ))}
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
