import { fmt, yr, life, age, ini, focusRef, wrapLabel } from '../util.js'
import { Avatar, Act, Tag, SectionLabel, SectionHeader, ProgressBar, Kbd } from '../ui/atoms.jsx'
import { InlineConfirm, DashedAction } from '../ui/molecules.jsx'

export function PersonView({ app }) {
  const S = app.state
  const p = app.P(S.sel.id) || S.people[0]
  if (!p) {
    return (
      <div style="padding:26px 32px;color:var(--sub);font-size:12px">
        aucune fiche pour l'instant — créez une personne via <Kbd>⌘ k</Kbd>
      </div>
    )
  }

  const evs = app.evOf(p.id)
  // `v` porte les dates déduites des événements ; `p` reste la fiche brute,
  // seule modifiable (nom, profession).
  const v = app.dated(p)
  const par = app.parents(p.id), ch = app.children(p.id), sib = app.siblings(p.id)
  const { pct, manquants } = app.completude(p)

  // `field` : propriété modifiable au clic, ou null quand la valeur est dérivée
  // des événements (naissance, décès, parenté…) et donc en lecture seule.
  const editable = app.peutEditer()
  const mkField = (slot, label, value, field, hint) => ({
    slot, label, value: value || '—', field: editable ? field : null,
    editing: S.editing === slot,
    hint: field ? (hint || 'modifier') : 'lecture seule'
  })
  const fields = [
    mkField('name', 'nom complet', p.name, 'name', 'renommer'),
    mkField('birth', 'naissance', fmt(v.birth), null),
    mkField('bpName', 'lieu de naissance', (app.L(v.bp) || {}).name, null),
    mkField('death', 'décès', v.death ? fmt(v.death) + ' · ' + ((app.L(v.dp) || {}).name || '—') : 'vivant·e', null),
    mkField('age', 'âge', age(v), null),
    mkField('job', 'profession', p.job, 'job', 'modifier'),
    mkField('parentsF', 'parents', app.names(par), null),
    mkField('sibF', 'fratrie', app.names(sib), null),
    mkField('chF', 'enfants', app.names(ch), null),
    mkField('lieuxF', 'lieux traversés', [...new Set(evs.map(e => e.place).filter(Boolean))].map(i => (app.L(i) || {}).name).join(', '), null)
  ]

  // Édition en ligne, partagée par le titre et les lignes de la carte d'identité.
  const editInput = (field, style) => (
    <input
      ref={focusRef}
      value={S.editVal}
      onInput={(e) => app.setState({ editVal: e.target.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.target.blur()
        if (e.key === 'Escape') { e.stopPropagation(); app.cancelEdit() }
      }}
      onBlur={() => app.commitEdit(p.id, field)}
      style={style}
    />
  )

  // Seule la parenté figure ici : elle est immuable, là où une union se défait.
  const rel = []
  par.forEach(i => rel.push([i, 'parent']))
  ch.forEach(i => rel.push([i, 'enfant']))
  sib.forEach(i => rel.push([i, 'fratrie']))
  // Le graphe est tracé dans son propre repère, mis à l'échelle par le
  // `viewBox` : c'est ce qui le garde centré quelle que soit la largeur réelle
  // de la colonne — positionner des blocs HTML en pixels depuis un centre
  // supposé les décalait dès que la colonne s'élargissait.
  const cx = 215, cy = 145
  const CAR = 16               // caractères par ligne avant repli
  const LARG_CAR = 6.7         // avance d'un caractère en 11px monospace
  const H_LIGNE = 13
  const nodes = rel.slice(0, 8).map((r, i, arr) => {
    const a = (-Math.PI / 2) + (i * 2 * Math.PI / Math.max(arr.length, 1))
    const lignes = wrapLabel((app.P(r[0]) || {}).name, CAR)
    const larg = Math.max(...lignes.map(l => l.length), r[1].length) * LARG_CAR + 16
    return {
      x: Math.round(cx + Math.cos(a) * 142), y: Math.round(cy + Math.sin(a) * 98),
      lignes, larg, haut: lignes.length * H_LIGNE + 20,
      rel: r[1], id: r[0]
    }
  })
  // Le cadre épouse le dessin plutôt que l'inverse : un patronyme qu'on refuse
  // de couper élargit sa carte, et c'est le graphe entier qui se réduit — rien
  // ne peut sortir du rectangle, et `xMidYMid` l'y centre.
  const bornes = nodes
    .map(n => [n.x - n.larg / 2, n.y - n.haut / 2, n.x + n.larg / 2, n.y + n.haut / 2])
    .concat([[cx - 27, cy - 27, cx + 27, cy + 27]])
  const x0 = Math.min(...bornes.map(b => b[0])) - 4
  const y0 = Math.min(...bornes.map(b => b[1])) - 4
  const vb = [x0, y0, Math.max(...bornes.map(b => b[2])) + 4 - x0, Math.max(...bornes.map(b => b[3])) + 4 - y0]

  const confirming = S.confirmDel === p.id
  const tags = [p.job, v.death ? 'décédé·e' : 'vivant·e', (app.L(v.bp) || {}).name, evs.length + ' événements'].filter(Boolean)

  return (
    <div style="padding:26px 32px 80px;max-width:1180px">

      <div data-hov style="display:flex;align-items:flex-start;gap:18px;padding-bottom:22px;border-bottom:1px solid var(--line)">
        <Avatar name={p.name} size={64} fontSize={20} color="var(--main)" />
        <div style="flex:1">
          <div style="display:flex;align-items:baseline;gap:12px">
            {editable && S.editing === 'title'
              ? editInput('name', 'font-size:28px;font-weight:500;letter-spacing:-.03em;color:var(--main);border-bottom:1px solid var(--main);min-width:min(100%,420px)')
              : <h1 data-edit={editable || null} onClick={() => editable && app.startEdit('title', p.name)} title={editable ? 'renommer' : null} style="margin:0;font-size:28px;font-weight:500;letter-spacing:-.03em">{p.name}</h1>}
            <span style="font-size:12px;color:var(--sub)">{life(v)}</span>
          </div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            {tags.map(t => <Tag key={t}>{t}</Tag>)}
          </div>
        </div>
        <div style="text-align:right">
          <SectionLabel style="letter-spacing:.1em">DOSSIER</SectionLabel>
          <div style="font-size:20px;color:var(--main);margin-top:2px">{pct}%</div>
          <div style="display:flex;justify-content:flex-end;margin-top:6px" title={manquants.length ? 'manque : ' + manquants.join(', ') : 'dossier complet'}><ProgressBar pct={pct} /></div>
          {manquants.length ? (
            <div style="font-size:10px;color:var(--sub);max-width:200px;margin:6px 0 0 auto;text-wrap:pretty">manque : {manquants.join(', ')}</div>
          ) : null}
          {!editable ? null : !confirming ? (
            <Act onClick={() => app.setState({ confirmDel: p.id })} style="display:inline-block;margin-top:12px;cursor:pointer">supprimer la fiche</Act>
          ) : (
            <div style="margin-top:12px;text-align:right">
              <div style="font-size:10px;color:var(--sub);max-width:180px;margin-left:auto;text-wrap:pretty">détache la personne de ses {evs.length} événements</div>
              <div style="display:flex;justify-content:flex-end;margin-top:6px">
                <InlineConfirm size={11} onConfirm={() => app.delPerson(p.id)} onCancel={() => app.setState({ confirmDel: null })} />
              </div>
            </div>
          )}
        </div>
      </div>

      {app.anomaliesDe(p.id).map((a, i) => (
        <div key={a.code + i} onClick={() => app.setState({ view: 'coherence' })} style={`margin-top:16px;padding:10px 12px;border-left:2px solid ${a.gravite === 'erreur' ? 'var(--err)' : 'var(--line)'};font-size:11px;color:var(--sub);cursor:pointer;text-wrap:pretty`}>
          <span style={a.gravite === 'erreur' ? 'color:var(--err)' : ''}>{a.gravite === 'erreur' ? 'incohérence' : 'à vérifier'}</span> — {a.message}
        </div>
      ))}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:36px;margin-top:26px;align-items:start">

        <section>
          <SectionLabel style="display:block;margin-bottom:10px">CARTE D'IDENTITÉ</SectionLabel>
          {fields.map(f => (
            <div key={f.slot} data-row style="display:flex;align-items:baseline;gap:10px;padding:6px 8px;cursor:default">
              <span style="font-size:11px;color:var(--sub);flex:0 1 122px;min-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{f.label}</span>
              <span style="flex:1;min-width:8px;border-bottom:1px dotted var(--line);transform:translateY(-3px)"></span>
              {f.editing ? (
                editInput(f.field, 'text-align:right;font-size:12px;color:var(--main);border-bottom:1px solid var(--main);min-width:180px')
              ) : f.field ? (
                <span data-edit onClick={() => app.startEdit(f.slot, p[f.field])} style="font-size:12px;text-align:right;flex:0 1 auto;text-wrap:pretty">{f.value}</span>
              ) : (
                <span style="font-size:12px;text-align:right;flex:0 1 auto;text-wrap:pretty">{f.value}</span>
              )}
              <Act style="flex:0 0 auto">{f.hint}</Act>
            </div>
          ))}

          <div style="margin-top:30px">
            <SectionHeader label="LIENS DIRECTS" right={(nodes.length + 1) + ' entités'} style="margin-bottom:10px" />
            <div style="border:1px solid var(--line);background:var(--subalt);height:290px">
              <svg viewBox={vb.join(' ')} preserveAspectRatio="xMidYMid meet" width="100%" height="100%">
                {nodes.map(n => <line key={n.id} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke="var(--line)" stroke-width="1" />)}
                <rect x={cx - 27} y={cy - 27} width="54" height="54" fill="var(--main)" />
                <text x={cx} y={cy} text-anchor="middle" dominant-baseline="central" font-size="13" fill="var(--bg)">{ini(p.name)}</text>
                {nodes.map(n => (
                  <g key={n.id + n.rel} data-noeud onClick={() => app.select('person', n.id)}>
                    <rect x={n.x - n.larg / 2} y={n.y - n.haut / 2} width={n.larg} height={n.haut} fill="var(--bg)" stroke="var(--line)" />
                    {n.lignes.map((l, j) => (
                      <text key={j} x={n.x} y={n.y - n.haut / 2 + 15 + j * 13} text-anchor="middle" font-size="11" fill="var(--text)">{l}</text>
                    ))}
                    <text x={n.x} y={n.y + n.haut / 2 - 6} text-anchor="middle" font-size="9" letter-spacing=".06em" fill="var(--sub)">{n.rel}</text>
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </section>

        <section>
          <SectionHeader label="CHRONOLOGIE" right={evs.length ? yr(evs[evs.length - 1].date) + ' ← ' + yr(evs[0].date) : '—'} style="margin-bottom:10px" />
          {evs.slice().reverse().map(e => (
            <div key={e.id} data-row onClick={() => app.select('event', e.id)} style="position:relative;display:grid;grid-template-columns:78px 1fr auto;gap:14px;padding:11px 10px;border-left:1px solid var(--line);cursor:pointer">
              <span style={`position:absolute;left:-3px;top:17px;width:5px;height:5px;background:${e.type === 'décès' ? 'var(--err)' : 'var(--main)'}`}></span>
              <span style="font-size:11px;color:var(--main)">{fmt(e.date)}</span>
              <div style="min-width:0">
                <div style="display:flex;align-items:baseline;gap:9px">
                  <span style="font-size:13px">{e.title}</span>
                  <Tag style="padding:1px 6px;letter-spacing:0">{e.type}</Tag>
                </div>
                <div style="font-size:11px;color:var(--sub);margin-top:4px">
                  {[(app.L(e.place) || {}).name, 'rôle : ' + app.roleIn(e, p.id), e.parts.length > 1 ? e.parts.filter(x => x[0] !== p.id).map(x => (app.P(x[0]) || {}).name).join(' · ') : null].filter(Boolean).join('  —  ')}
                </div>
              </div>
              {editable && (
                <Act style="align-self:center;display:flex;gap:10px">
                  <span onClick={(ev) => { ev.stopPropagation(); app.openDraft(e.id) }} style="cursor:pointer">modifier</span>
                  <span onClick={(ev) => { ev.stopPropagation(); app.delEvent(e.id) }} style="color:var(--err);cursor:pointer">supprimer</span>
                </Act>
              )}
            </div>
          ))}
          {editable && <DashedAction onClick={() => app.openDraft()} style="margin-top:8px">rattacher un événement à cette personne</DashedAction>}
        </section>
      </div>
    </div>
  )
}
