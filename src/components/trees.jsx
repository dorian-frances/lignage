import { useState } from 'preact/hooks'
import * as db from '../db.js'
import { fmt, focusRef } from '../util.js'
import { Logo, Cursor, SectionHeader, Act } from '../ui/atoms.jsx'
import { InlineConfirm, DashedAction } from '../ui/molecules.jsx'

// Écran d'accueil : choisir son arbre, comme un sélecteur de vault Obsidian.
// Le dernier arbre ouvert est mémorisé — cet écran n'apparaît qu'au premier
// lancement ou après « changer d'arbre ».
export function TreePicker({ app }) {
  const S = app.state
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [confirming, setConfirming] = useState(null)

  const create = () => {
    const n = name.trim()
    if (n) app.createTree(n)
  }

  return (
    <div data-theme={S.theme} style="min-height:100vh;background:var(--bg);color:var(--text);font-family:'JetBrains Mono','SFMono-Regular',monospace;font-size:13px;display:flex;align-items:center;justify-content:center">
      <div style="width:min(480px,92vw);animation:pop .18s ease-out">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
          <Logo size={30} fontSize={16} />
          <span style="font-weight:500;font-size:20px;letter-spacing:-.02em">lignage</span>
          <Cursor fontSize={20} />
        </div>
        <div style="color:var(--sub);font-size:12px;margin-bottom:26px;text-wrap:pretty">
          chaque arbre généalogique est un espace indépendant — personnes, événements et lieux
        </div>

        {/* Sans cela, un échec de chargement se confondrait avec un compte
            vierge — et l'on croirait ses arbres perdus. */}
        {S.loadError && (
          <div style="margin-bottom:20px;padding:10px 12px;border-left:2px solid var(--err);font-size:11px;color:var(--sub);text-wrap:pretty">
            <span style="color:var(--err)">vos arbres n'ont pas pu être chargés</span> — ils ne sont pas perdus.
            <div style="margin-top:6px;font-family:inherit">{S.loadError}</div>
          </div>
        )}

        <SectionHeader label="ARBRES" right={S.trees.length} style="margin-bottom:6px" />
        {S.trees.map(t => (
          <div key={t.id} data-row onClick={() => app.openTree(t)} style="display:flex;align-items:center;gap:10px;padding:9px 10px;cursor:pointer;border-bottom:1px solid var(--line)">
            <span style="color:var(--main);font-size:11px">◆</span>
            <span style="flex:1;font-size:13px">{t.name}</span>
            {app.role(t) !== 'proprietaire' && (
              <span style="font-size:10px;color:var(--sub);letter-spacing:.06em">partagé · {app.role(t) === 'editeur' ? 'éditeur' : 'lecteur'}</span>
            )}
            {app.role(t) !== 'proprietaire' ? null : confirming !== t.id ? (
              <Act style="display:flex;gap:10px;align-items:center">
                <span>{fmt((t.created_at || '').slice(0, 10))}</span>
                <span onClick={(e) => { e.stopPropagation(); setConfirming(t.id) }} title="supprimer" style="font-size:11px;cursor:pointer">×</span>
              </Act>
            ) : (
              <span onClick={(e) => e.stopPropagation()}>
                <InlineConfirm
                  label="tout supprimer"
                  onConfirm={() => { setConfirming(null); app.deleteTree(t.id) }}
                  onCancel={() => setConfirming(null)}
                />
              </span>
            )}
          </div>
        ))}
        {S.trees.length === 0 && (
          <div style="padding:14px 10px;color:var(--sub);font-size:11px;border-bottom:1px solid var(--line)">
            aucun arbre pour l'instant
          </div>
        )}

        {!creating ? (
          <DashedAction onClick={() => setCreating(true)} style="margin-top:14px">créer un arbre</DashedAction>
        ) : (
          <div style="margin-top:14px;display:flex;align-items:center;gap:10px;border:1px dashed var(--line);padding:11px 10px">
            <span style="color:var(--main)">+</span>
            <input
              ref={focusRef}
              value={name}
              onInput={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') create()
                if (e.key === 'Escape') { e.stopPropagation(); setCreating(false); setName('') }
              }}
              placeholder="nom de l'arbre — famille martin, branche maternelle…"
              style="flex:1;font-size:12px;color:var(--text)"
            />
            <span onClick={create} style={`font-size:11px;cursor:pointer;color:${name.trim() ? 'var(--main)' : 'var(--sub)'}`}>créer</span>
          </div>
        )}

        <div style="display:flex;gap:18px;margin-top:26px;font-size:10px;color:var(--sub)">
          <span>↵ créer</span>
          <span onClick={() => app.toggleTheme()} style="cursor:pointer">thème {S.theme === 'dark' ? 'clair' : 'sombre'}</span>
          {db.mode === 'local' && <span>mode local</span>}
          {db.mode === 'supabase' && <span onClick={() => db.signOut()} style="cursor:pointer">déconnexion</span>}
        </div>
      </div>
    </div>
  )
}
