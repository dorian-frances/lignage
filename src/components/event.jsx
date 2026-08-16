import { fmt, eventLinks, missingRolesHint } from '../util.js'
import { Avatar, Act, SectionLabel } from '../ui/atoms.jsx'
import { InlineConfirm } from '../ui/molecules.jsx'
import { VoisinageBloc } from './voisinage.jsx'

export function EventView({ app }) {
  const S = app.state
  const e = S.events.find(x => x.id === S.sel.id) || S.events[0]
  if (!e) return <div style="padding:26px 32px;color:var(--sub);font-size:12px">aucun événement</div>

  const relie = eventLinks(e.type, e.parts.map(p => p[1]))
  const editable = app.peutEditer()
  const confirming = S.confirmDel === e.id

  return (
    <div style="padding:26px 32px 80px;max-width:820px">
      <div data-hov style="display:flex;align-items:flex-start;justify-content:space-between;gap:20px">
        <div style="min-width:0">
          <SectionLabel>ÉVÉNEMENT · {e.type}</SectionLabel>
          <h1 style="margin:8px 0 0;font-size:26px;font-weight:500;letter-spacing:-.03em">{e.title}</h1>
          <div style="margin-top:6px;color:var(--main);font-size:12px">{fmt(e.date)}<span style="color:var(--sub)"> · {(app.L(e.place) || {}).name || 'lieu inconnu'}</span></div>
        </div>
        {!editable ? null : !confirming ? (
          <div style="display:flex;gap:14px;flex:0 0 auto;padding-top:2px">
            <span onClick={() => app.openDraft(e.id)} style="font-size:11px;color:var(--main);cursor:pointer">modifier</span>
            <Act onClick={() => app.setState({ confirmDel: e.id })} style="cursor:pointer">supprimer</Act>
          </div>
        ) : (
          <div style="flex:0 0 auto;padding-top:2px">
            <InlineConfirm size={11} onConfirm={() => { app.delEvent(e.id); app.setState({ confirmDel: null }) }} onCancel={() => app.setState({ confirmDel: null })} />
          </div>
        )}
      </div>

      {!relie && (
        <div data-row onClick={() => editable && app.openDraft(e.id)} style="margin-top:20px;padding:10px 12px;border-left:2px solid var(--err);font-size:11px;color:var(--sub);cursor:pointer;text-wrap:pretty">
          <span style="color:var(--err)">cet événement n'apparaît pas dans l'arbre</span> — il lui faut {missingRolesHint(e.type)}. cliquer pour corriger les rôles.
        </div>
      )}

      <SectionLabel style="display:block;margin-top:26px;margin-bottom:8px">PERSONNES RATTACHÉES</SectionLabel>
      {e.parts.map(x => (
        <div key={x[0]} data-row onClick={() => app.select('person', x[0])} style="display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line)">
          <Avatar name={(app.P(x[0]) || {}).name} size={22} />
          <span style="flex:1;font-size:12px">{(app.P(x[0]) || {}).name}</span>
          <span style="font-size:10px;color:var(--main);letter-spacing:.06em">{x[1]}</span>
        </div>
      ))}
      <SectionLabel style="display:block;margin-top:26px;margin-bottom:8px">NOTE</SectionLabel>
      <p style="margin:0;color:var(--text);font-size:13px;max-width:62ch;text-wrap:pretty">{e.note || "Aucune note pour l'instant."}</p>
      <div style="margin-top:24px;font-size:11px;color:var(--sub)">source · {e.source || '—'}</div>

      <div style="margin-top:30px;max-width:520px">
        <VoisinageBloc app={app} depart={{ kind: 'event', id: e.id }} />
      </div>
    </div>
  )
}
