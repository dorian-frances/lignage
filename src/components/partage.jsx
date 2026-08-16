import { useState } from 'preact/hooks'
import { EDITEUR, LECTEUR } from '../model.js'
import { focusRef } from '../util.js'
import { Act, SectionLabel } from '../ui/atoms.jsx'
import { InlineConfirm } from '../ui/molecules.jsx'

const LIBELLE = { [EDITEUR]: 'éditeur', [LECTEUR]: 'lecteur' }

export function PartagePanel({ app }) {
  const S = app.state
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(LECTEUR)
  const [confirme, setConfirme] = useState(null)

  const valide = /\S+@\S+\.\S+/.test(email.trim())
  const inviter = () => {
    if (!valide) return
    app.partager(email, role)
    setEmail('')
  }

  return (
    <div onClick={() => app.setState({ partageOpen: false })} style="position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;justify-content:flex-end;z-index:50">
      <div onClick={(e) => e.stopPropagation()} style="width:min(460px,94vw);height:100%;background:var(--bg);border-left:1px solid var(--line);overflow-y:auto;animation:slide .16s ease-out">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)">
          <span style="font-size:13px">partager « {S.tree.name} »</span>
          <span onClick={() => app.setState({ partageOpen: false })} style="font-size:10px;color:var(--sub);cursor:pointer">esc</span>
        </div>

        <div style="padding:20px;display:flex;flex-direction:column;gap:22px">
          <div style="font-size:11px;color:var(--sub);text-wrap:pretty">
            L'invitation vaut par l'adresse : la personne n'a pas besoin d'avoir déjà un compte,
            l'accès s'ouvrira à sa première connexion Google.
          </div>

          <div>
            <SectionLabel style="display:block;margin-bottom:7px">INVITER</SectionLabel>
            <input
              ref={focusRef}
              value={email}
              onInput={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') inviter() }}
              placeholder="adresse@exemple.fr"
              inputMode="email"
              style="width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px"
            />
            <div style="display:flex;gap:8px;margin-top:12px;align-items:center">
              {[LECTEUR, EDITEUR].map(r => (
                <span key={r} data-active={role === r ? '1' : null} onClick={() => setRole(r)} style="cursor:pointer;font-size:10px;padding:3px 8px;background:var(--subalt);color:var(--sub)">{LIBELLE[r]}</span>
              ))}
              <span style="flex:1"></span>
              <span onClick={inviter} data-active={valide ? '1' : null} style={`cursor:pointer;font-size:12px;padding:8px 16px;background:var(--subalt);color:${valide ? 'var(--main)' : 'var(--sub)'}`}>inviter</span>
            </div>
            <div style="margin-top:8px;font-size:10px;color:var(--sub);text-wrap:pretty">
              {role === EDITEUR ? 'un éditeur peut ajouter et corriger' : 'un lecteur consulte sans rien modifier'}
            </div>
          </div>

          {S.partageErreur && (
            <div style="font-size:10px;color:var(--err);text-wrap:pretty">{S.partageErreur}</div>
          )}

          <div>
            <SectionLabel style="display:block;margin-bottom:7px">ACCÈS ACCORDÉS</SectionLabel>
            {!S.membresArbre.length && <div style="font-size:11px;color:var(--sub)">personne d'autre pour l'instant</div>}
            {S.membresArbre.map(m => (
              <div key={m.email} data-row style="display:flex;align-items:center;gap:10px;padding:8px 6px">
                <span style="flex:1;font-size:12px;overflow:hidden;text-overflow:ellipsis">{m.email}</span>
                <span style="font-size:10px;color:var(--main);letter-spacing:.06em">{LIBELLE[m.role] || m.role}</span>
                {confirme === m.email ? (
                  <InlineConfirm label="retirer" onConfirm={() => { setConfirme(null); app.retirerPartage(m.email) }} onCancel={() => setConfirme(null)} />
                ) : (
                  <Act onClick={() => setConfirme(m.email)} style="color:var(--err);cursor:pointer">retirer</Act>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
