import * as db from '../db.js'
import { Logo, Cursor, Kbd, Square, Act } from '../ui/atoms.jsx'

export function Header({ app }) {
  const S = app.state
  const email = S.session?.user?.email
  const erreurs = app.anomalies().filter(a => a.gravite === 'erreur').length
  return (
    <header style="display:flex;align-items:center;justify-content:space-between;padding:0 18px;height:52px;border-bottom:1px solid var(--line)">
      <div style="display:flex;align-items:center;gap:10px">
        <Logo />
        <span style="font-weight:500;letter-spacing:-.02em">lignage</span>
        <Cursor />
        <span onClick={() => app.closeTree()} title="changer d'arbre" style="color:var(--sub);font-size:11px;margin-left:6px;cursor:pointer">
          {S.tree.name}{db.mode === 'local' ? ' · local' : ''}
        </span>
      </div>
      <nav style="display:flex;align-items:center;gap:22px">
        <span data-on={S.view === 'dossier' ? '1' : null} onClick={() => app.setState({ view: 'dossier' })} style="cursor:pointer;color:var(--sub);font-size:12px">dossiers</span>
        <span data-on={S.view === 'tree' ? '1' : null} onClick={() => app.setState({ view: 'tree' })} style="cursor:pointer;color:var(--sub);font-size:12px">arbre</span>
        <span data-on={S.view === 'frise' ? '1' : null} onClick={() => app.setState({ view: 'frise' })} style="cursor:pointer;color:var(--sub);font-size:12px">frise</span>
        <span data-on={S.view === 'coherence' ? '1' : null} onClick={() => app.setState({ view: 'coherence' })} style="cursor:pointer;color:var(--sub);font-size:12px;display:flex;align-items:baseline;gap:6px">
          <span>cohérence</span>
          {erreurs > 0 && <span style="font-size:10px;color:var(--err)">{erreurs}</span>}
        </span>
      </nav>
      <div style="display:flex;align-items:center;gap:16px">
        <span onClick={() => app.setState({ paletteOpen: true, pq: '', pIdx: 0 })} style="cursor:pointer;display:flex;align-items:center;gap:8px;color:var(--sub);font-size:11px">
          <span>rechercher</span>
          <Kbd>⌘ k</Kbd>
        </span>
        <span onClick={() => app.toggleTheme()} title="thème" style="cursor:pointer;color:var(--sub);font-size:11px;display:flex;align-items:center;gap:6px">
          <Square />
          <span>{S.theme === 'dark' ? 'sombre' : 'clair'}</span>
        </span>
        {app.peutPartager() && db.mode === 'supabase' && (
          <span onClick={() => { app.setState({ partageOpen: true }); app.chargerMembres() }} style="cursor:pointer;color:var(--sub);font-size:11px">partage</span>
        )}
        {!app.peutEditer() && (
          <span title="vous consultez cet arbre sans pouvoir le modifier" style="font-size:10px;color:var(--sub);background:var(--subalt);padding:2px 6px">lecture seule</span>
        )}
        {email && (
          <span data-hov style="display:flex;align-items:center;gap:10px;font-size:11px;color:var(--sub)">
            <span>{email}</span>
            <Act onClick={() => db.signOut()} style="color:var(--err);cursor:pointer">déconnexion</Act>
          </span>
        )}
      </div>
    </header>
  )
}
