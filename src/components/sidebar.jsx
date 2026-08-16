import { fmt, life, eventLinks } from '../util.js'
import { TRIS } from '../model.js'
import { Avatar, Act, SectionHeader } from '../ui/atoms.jsx'
import { InlineConfirm, DashedAction } from '../ui/molecules.jsx'

export function Sidebar({ app }) {
  const S = app.state
  const q = S.query.toLowerCase()
  const mk = (t) => !q || (t || '').toLowerCase().includes(q)

  const people = app.trierPersonnes(S.people.filter(p => mk(p.name)))
  const events = S.events.slice().sort((a, b) => a.date < b.date ? -1 : 1).filter(e => mk(e.title) || mk(e.type))
  const places = S.places.filter(p => mk(p.name))
  const editable = app.peutEditer()

  return (
    <aside style="border-right:1px solid var(--line);display:flex;flex-direction:column;overflow:hidden">
      <div style="padding:12px 14px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px">
        <span style="color:var(--main);font-size:12px">/</span>
        <input value={S.query} onInput={(e) => app.setState({ query: e.target.value })} placeholder="filtrer les entités" style="width:100%;font-size:12px;color:var(--text)" />
      </div>
      <div style="overflow-y:auto;padding-bottom:24px">

        {S.people.length === 0 && editable && (
          <DashedAction onClick={() => app.importSeed()} style="margin:14px;text-wrap:pretty">
            arbre vide — importer le jeu de démonstration (famille Vasseur)
          </DashedAction>
        )}

        <div style="padding:14px 14px 6px">
          <SectionHeader label="PERSONNES" right={S.people.length} />
          {/* Trois mots en petit plutôt qu'un menu déroulant : le choix courant
              se lit sans clic, et changer d'ordre ne demande qu'un geste. */}
          <div style="display:flex;gap:8px;margin-top:6px">
            {TRIS.map(t => (
              <span
                key={t.cle}
                data-on={S.tri === t.cle ? '1' : null}
                onClick={() => app.setTri(t.cle)}
                style="cursor:pointer;font-size:10px;color:var(--sub)"
              >{t.label}</span>
            ))}
          </div>
        </div>
        {people.map(p => (
          <div key={p.id} data-row data-sel={S.sel.kind === 'person' && S.sel.id === p.id ? '1' : null} onClick={() => app.select('person', p.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <Avatar name={p.name} />
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px">{p.name}</span>
            {!editable ? null : S.confirmDel !== p.id ? (
              <Act style="display:flex;gap:8px;align-items:center">
                <span>{life(app.dated(p))}</span>
                <span onClick={(e) => { e.stopPropagation(); app.setState({ confirmDel: p.id }) }} title="supprimer" style="font-size:11px;cursor:pointer">×</span>
              </Act>
            ) : (
              <span onClick={(e) => e.stopPropagation()}>
                <InlineConfirm
                  onConfirm={() => app.delPerson(p.id)}
                  onCancel={() => app.setState({ confirmDel: null })}
                />
              </span>
            )}
          </div>
        ))}

        <SectionHeader label="ÉVÉNEMENTS" right={S.events.length} style="padding:18px 14px 6px" />
        {events.map(e => (
          <div key={e.id} data-row data-sel={S.sel.kind === 'event' && S.sel.id === e.id ? '1' : null} onClick={() => app.select('event', e.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <span style="font-size:10px;color:var(--main);flex:0 0 62px">{fmt(e.date)}</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px">{e.title}</span>
            {!eventLinks(e.type, e.parts.map(p => p[1]))
              ? <span title="n'apparaît pas dans l'arbre : rôles à compléter" style="font-size:11px;color:var(--err);flex:0 0 auto">!</span>
              : <Act>{e.type}</Act>}
          </div>
        ))}

        <SectionHeader label="LIEUX" right={S.places.length} style="padding:18px 14px 6px" />
        {places.map(l => (
          <div key={l.id} data-row data-sel={S.sel.kind === 'place' && S.sel.id === l.id ? '1' : null} onClick={() => app.select('place', l.id)} style="display:flex;align-items:center;gap:9px;padding:6px 14px;cursor:pointer">
            <span style="color:var(--sub);font-size:11px">◻</span>
            <span style="flex:1;font-size:12px">{l.name}</span>
            <Act>{S.events.filter(e => e.place === l.id).length}</Act>
          </div>
        ))}
      </div>
    </aside>
  )
}
