import * as db from '../db.js'

export function Header({ app }) {
  const S = app.state
  const email = S.session?.user?.email
  return (
    <header style="display:flex;align-items:center;justify-content:space-between;padding:0 18px;height:52px;border-bottom:1px solid var(--line)">
      <div style="display:flex;align-items:center;gap:10px">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;background:var(--main);color:var(--bg);font-weight:700;font-size:12px">L</span>
        <span style="font-weight:500;letter-spacing:-.02em">lignage</span>
        <span style="color:var(--main);animation:blink 1.1s steps(1) infinite">_</span>
        <span style="color:var(--sub);font-size:11px;margin-left:6px">{db.mode === 'local' ? 'mode local' : 'famille'}</span>
      </div>
      <nav style="display:flex;align-items:center;gap:22px">
        <span data-on={S.view === 'dossier' ? '1' : null} onClick={() => app.setState({ view: 'dossier' })} style="cursor:pointer;color:var(--sub);font-size:12px">dossiers</span>
        <span data-on={S.view === 'tree' ? '1' : null} onClick={() => app.setState({ view: 'tree' })} style="cursor:pointer;color:var(--sub);font-size:12px">arbre</span>
      </nav>
      <div style="display:flex;align-items:center;gap:16px">
        <span onClick={() => app.setState({ paletteOpen: true, pq: '', pIdx: 0 })} style="cursor:pointer;display:flex;align-items:center;gap:8px;color:var(--sub);font-size:11px">
          <span>rechercher</span>
          <span style="background:var(--subalt);padding:2px 6px;letter-spacing:.06em">⌘ k</span>
        </span>
        <span onClick={() => app.toggleTheme()} title="thème" style="cursor:pointer;color:var(--sub);font-size:11px;display:flex;align-items:center;gap:6px">
          <span style="width:9px;height:9px;background:var(--main);display:inline-block"></span>
          <span>{S.theme === 'dark' ? 'sombre' : 'clair'}</span>
        </span>
        {email && (
          <span data-hov style="display:flex;align-items:center;gap:10px;font-size:11px;color:var(--sub)">
            <span>{email}</span>
            <span data-act onClick={() => db.signOut()} style="opacity:0;cursor:pointer;color:var(--err)">déconnexion</span>
          </span>
        )}
      </div>
    </header>
  )
}
