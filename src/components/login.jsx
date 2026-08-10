import * as db from '../db.js'
import { Logo, Cursor, Square } from '../ui/atoms.jsx'

export function Login({ app }) {
  const S = app.state
  return (
    <div data-theme={S.theme} style="min-height:100vh;background:var(--bg);color:var(--text);font-family:'JetBrains Mono','SFMono-Regular',monospace;font-size:13px;display:flex;align-items:center;justify-content:center">
      <div style="display:flex;flex-direction:column;align-items:center;gap:26px;animation:pop .18s ease-out">
        <div style="display:flex;align-items:center;gap:10px">
          <Logo size={30} fontSize={16} />
          <span style="font-weight:500;font-size:20px;letter-spacing:-.02em">lignage</span>
          <Cursor fontSize={20} />
        </div>
        <div style="color:var(--sub);font-size:12px;max-width:44ch;text-align:center;text-wrap:pretty">
          l'arbre généalogique de la famille — personnes, événements et lieux reliés entre eux
        </div>
        <span onClick={() => db.signInWithGoogle()} style="cursor:pointer;font-size:12px;padding:10px 20px;background:var(--subalt);color:var(--main);display:flex;align-items:center;gap:10px">
          <Square />
          continuer avec google
        </span>
        <span onClick={() => app.toggleTheme()} style="cursor:pointer;color:var(--sub);font-size:11px">thème {S.theme === 'dark' ? 'clair' : 'sombre'}</span>
      </div>
    </div>
  )
}
