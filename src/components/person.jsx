import { focusRef } from '../app.jsx'

export function PersonView({ app }) {
  const S = app.state
  const p = app.P(S.sel.id) || S.people[0]
  if (!p) {
    return (
      <div style="padding:26px 32px;color:var(--sub);font-size:12px">
        aucune fiche pour l'instant — créez une personne via <span style="background:var(--subalt);padding:2px 6px">⌘ k</span>
      </div>
    )
  }

  const evs = app.evOf(p.id)
  const par = app.parents(p.id), ch = app.children(p.id), sp = app.spouses(p.id), sib = app.siblings(p.id)
  const filled = [p.birth, p.death, p.job, p.bp, par.length, sp.length, evs.length > 3].filter(Boolean).length
  const pct = Math.round((filled / 7) * 100)

  const mkField = (key, label, value, editable, hint) => {
    const editing = S.editing === key
    return { key, label, value: value || '—', editing, editable, hint: editable ? (hint || 'modifier') : 'lecture seule' }
  }
  const fields = [
    mkField('name', 'nom complet', p.name, true, 'renommer'),
    mkField('birth', 'naissance', app.fmt(p.birth), false),
    mkField('bpName', 'lieu de naissance', (app.L(p.bp) || {}).name, false),
    mkField('death', 'décès', p.death ? app.fmt(p.death) + ' · ' + ((app.L(p.dp) || {}).name || '—') : 'vivant·e', false),
    mkField('age', 'âge', app.age(p), false),
    mkField('job', 'profession', p.job, true, 'modifier'),
    mkField('parentsF', 'parents', app.names(par), false),
    mkField('sibF', 'fratrie', app.names(sib), false),
    mkField('spF', 'conjoint·e', app.names(sp), false),
    mkField('chF', 'enfants', app.names(ch), false),
    mkField('lieuxF', 'lieux traversés', [...new Set(evs.map(e => e.place).filter(Boolean))].map(i => (app.L(i) || {}).name).join(', '), false)
  ]

  const rel = []
  par.forEach(i => rel.push([i, 'parent']))
  sp.forEach(i => rel.push([i, 'conjoint']))
  ch.forEach(i => rel.push([i, 'enfant']))
  sib.forEach(i => rel.push([i, 'fratrie']))
  const W = 430, H = 290, cx = W / 2, cy = H / 2
  const nodes = rel.slice(0, 8).map((r, i, arr) => {
    const a = (-Math.PI / 2) + (i * 2 * Math.PI / Math.max(arr.length, 1))
    return {
      x: Math.round(cx + Math.cos(a) * (W * 0.33)), y: Math.round(cy + Math.sin(a) * (H * 0.34)),
      name: (app.P(r[0]) || {}).name, rel: r[1], id: r[0]
    }
  })

  const confirming = S.confirmDel === p.id
  const tags = [p.job, p.death ? 'décédé·e' : 'vivant·e', (app.L(p.bp) || {}).name, evs.length + ' événements'].filter(Boolean)

  return (
    <div style="padding:26px 32px 80px;max-width:1180px">

      <div data-hov style="display:flex;align-items:flex-start;gap:18px;padding-bottom:22px;border-bottom:1px solid var(--line)">
        <span style="width:64px;height:64px;flex:0 0 64px;background:var(--subalt);color:var(--main);font-size:20px;display:flex;align-items:center;justify-content:center">{app.ini(p.name)}</span>
        <div style="flex:1">
          <div style="display:flex;align-items:baseline;gap:12px">
            <h1 style="margin:0;font-size:28px;font-weight:500;letter-spacing:-.03em">{p.name}</h1>
            <span style="font-size:12px;color:var(--sub)">{app.life(p)}</span>
          </div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            {tags.map(t => <span key={t} style="font-size:10px;letter-spacing:.06em;color:var(--sub);background:var(--subalt);padding:3px 8px">{t}</span>)}
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:10px;letter-spacing:.1em;color:var(--sub)">DOSSIER</div>
          <div style="font-size:20px;color:var(--main);margin-top:2px">{pct}%</div>
          <div style="width:120px;height:3px;background:var(--subalt);margin-top:6px">
            <div style={`height:3px;background:var(--main);width:${Math.round(120 * pct / 100)}px`}></div>
          </div>
          {!confirming ? (
            <span data-act onClick={() => app.setState({ confirmDel: p.id })} style="opacity:0;display:inline-block;margin-top:12px;font-size:10px;color:var(--sub);cursor:pointer">supprimer la fiche</span>
          ) : (
            <div style="margin-top:12px;text-align:right">
              <div style="font-size:10px;color:var(--sub);max-width:180px;margin-left:auto;text-wrap:pretty">détache la personne de ses {evs.length} événements</div>
              <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:6px">
                <span onClick={() => app.delPerson(p.id)} style="font-size:11px;color:var(--err);cursor:pointer">supprimer</span>
                <span onClick={() => app.setState({ confirmDel: null })} style="font-size:11px;color:var(--sub);cursor:pointer">annuler</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:36px;margin-top:26px;align-items:start">

        <section>
          <div style="font-size:10px;letter-spacing:.14em;color:var(--sub);margin-bottom:10px">CARTE D'IDENTITÉ</div>
          {fields.map(f => (
            <div key={f.key} data-row style="display:flex;align-items:baseline;gap:10px;padding:6px 8px;cursor:default">
              <span style="font-size:11px;color:var(--sub);flex:0 1 122px;min-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{f.label}</span>
              <span style="flex:1;min-width:8px;border-bottom:1px dotted var(--line);transform:translateY(-3px)"></span>
              {f.editing ? (
                <input
                  ref={focusRef}
                  value={S.editVal}
                  onInput={(e) => app.setState({ editVal: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur() }}
                  onBlur={() => app.updatePersonField(p.id, f.key, S.editVal)}
                  style="text-align:right;font-size:12px;color:var(--main);border-bottom:1px solid var(--main);min-width:180px"
                />
              ) : (
                <span onClick={() => f.editable && app.setState({ editing: f.key, editVal: (f.key === 'name' ? p.name : p[f.key]) || '' })} style="font-size:12px;text-align:right;flex:0 1 auto;text-wrap:pretty">{f.value}</span>
              )}
              <span data-act style="opacity:0;font-size:10px;color:var(--sub);flex:0 0 auto">{f.hint}</span>
            </div>
          ))}

          <div style="margin-top:30px">
            <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px">
              <span style="font-size:10px;letter-spacing:.14em;color:var(--sub)">LIENS DIRECTS</span>
              <span style="font-size:10px;color:var(--sub)">{nodes.length + 1} entités</span>
            </div>
            <div style="border:1px solid var(--line);background:var(--subalt);position:relative;height:290px">
              <svg width="100%" height="290" style="position:absolute;inset:0">
                {nodes.map(n => <line key={n.id} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke="var(--line)" stroke-width="1" />)}
              </svg>
              <div style={`position:absolute;left:${cx}px;top:${cy}px;transform:translate(-50%,-50%);width:54px;height:54px;background:var(--main);color:var(--bg);display:flex;align-items:center;justify-content:center;font-size:13px`}>{app.ini(p.name)}</div>
              {nodes.map(n => (
                <div key={n.id + n.rel} data-row onClick={() => app.select('person', n.id)} style={`position:absolute;left:${n.x}px;top:${n.y}px;transform:translate(-50%,-50%);padding:5px 8px;background:var(--bg);border:1px solid var(--line);cursor:pointer;display:flex;flex-direction:column;gap:2px;align-items:center`}>
                  <span style="font-size:11px;white-space:nowrap">{n.name}</span>
                  <span style="font-size:9px;color:var(--sub);letter-spacing:.06em">{n.rel}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section>
          <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px">
            <span style="font-size:10px;letter-spacing:.14em;color:var(--sub)">CHRONOLOGIE</span>
            <span style="font-size:10px;color:var(--sub)">{evs.length ? app.yr(evs[evs.length - 1].date) + ' ← ' + app.yr(evs[0].date) : '—'}</span>
          </div>
          {evs.slice().reverse().map(e => (
            <div key={e.id} data-row onClick={() => app.select('event', e.id)} style="position:relative;display:grid;grid-template-columns:78px 1fr auto;gap:14px;padding:11px 10px;border-left:1px solid var(--line);cursor:pointer">
              <span style={`position:absolute;left:-3px;top:17px;width:5px;height:5px;background:${e.type === 'décès' ? 'var(--err)' : 'var(--main)'}`}></span>
              <span style="font-size:11px;color:var(--main)">{app.fmt(e.date)}</span>
              <div style="min-width:0">
                <div style="display:flex;align-items:baseline;gap:9px">
                  <span style="font-size:13px">{e.title}</span>
                  <span style="font-size:10px;color:var(--sub);background:var(--subalt);padding:1px 6px">{e.type}</span>
                </div>
                <div style="font-size:11px;color:var(--sub);margin-top:4px">
                  {[(app.L(e.place) || {}).name, 'rôle : ' + app.roleIn(e, p.id), e.parts.length > 1 ? e.parts.filter(x => x[0] !== p.id).map(x => (app.P(x[0]) || {}).name).join(' · ') : null].filter(Boolean).join('  —  ')}
                </div>
              </div>
              <span data-act onClick={(ev) => { ev.stopPropagation(); app.delEvent(e.id) }} style="opacity:0;font-size:10px;color:var(--err);align-self:center;cursor:pointer">supprimer</span>
            </div>
          ))}
          <div data-row onClick={() => app.openDraft()} style="margin-top:8px;padding:11px 10px;border:1px dashed var(--line);color:var(--sub);font-size:11px;cursor:pointer;display:flex;gap:8px;align-items:center">
            <span style="color:var(--main)">+</span>
            <span>rattacher un événement à cette personne</span>
          </div>
        </section>
      </div>
    </div>
  )
}
