import { voisinage, disposerVoisinage, PROFONDEURS, PROFONDEUR_DEFAUT } from '../voisinage.js'
import { ini, wrapLabel } from '../util.js'
import { SectionHeader } from '../ui/atoms.jsx'

const CAR = 15               // caractères par ligne avant repli
const LARG_CAR = 6.7         // avance d'un caractère en 11px monospace
const H_LIGNE = 13

export function VoisinageBloc({ app, depart }) {
  const profondeur = app.state.profondeur ?? PROFONDEUR_DEFAUT
  const g = voisinage(app.state, depart, profondeur)

  // La mise en page a besoin de la taille réelle des cartes pour dimensionner
  // ses anneaux : on mesure d'abord, on dispose ensuite.
  const mesure = {}
  for (const n of g.noeuds) {
    const lignes = wrapLabel(n.name, CAR)
    mesure[n.cle] = {
      lignes,
      larg: Math.max(...lignes.map(l => l.length), (n.relation || '').length) * LARG_CAR + 16,
      haut: lignes.length * H_LIGNE + 20
    }
  }
  const pos = disposerVoisinage(g, { largeurDe: (n) => mesure[n.cle].larg, hauteurDe: () => 34 })

  const cartes = g.noeuds.filter(n => n.cle !== g.racine).map(n => ({
    ...n, ...mesure[n.cle], x: pos[n.cle].x, y: pos[n.cle].y
  }))

  // Le cadre épouse le dessin : un patronyme long élargit sa carte, et c'est le
  // graphe entier qui se réduit — rien ne peut déborder du rectangle.
  const bornes = cartes
    .map(n => [n.x - n.larg / 2, n.y - n.haut / 2, n.x + n.larg / 2, n.y + n.haut / 2])
    .concat([[-30, -30, 30, 30]])
  const x0 = Math.min(...bornes.map(b => b[0])) - 6
  const y0 = Math.min(...bornes.map(b => b[1])) - 6
  const vb = [x0, y0, Math.max(...bornes.map(b => b[2])) + 6 - x0, Math.max(...bornes.map(b => b[3])) + 6 - y0]

  const centre = g.noeuds.find(n => n.cle === g.racine)
  const parCle = Object.fromEntries(cartes.map(c => [c.cle, c]))

  return (
    <div>
      <SectionHeader
        label="VOISINAGE"
        right={
          <span style="display:flex;gap:8px;align-items:baseline">
            <span>{cartes.length} personne{cartes.length > 1 ? 's' : ''}{g.tronque ? ' (tronqué)' : ''}</span>
            {PROFONDEURS.map(d => (
              <span
                key={d}
                data-on={d === profondeur ? '1' : null}
                onClick={() => app.setProfondeur(d)}
                title={d === 1 ? 'parents, enfants, fratrie' : d === 2 ? 'jusqu’aux grands-parents et neveux' : 'jusqu’aux cousins'}
                style="cursor:pointer;font-size:10px;color:var(--sub)"
              >{d}</span>
            ))}
          </span>
        }
        style="margin-bottom:10px"
      />

      <div style="border:1px solid var(--line);background:var(--subalt);height:330px">
        <svg viewBox={vb.join(' ')} preserveAspectRatio="xMidYMid meet" width="100%" height="100%">
          {g.aretes.map((a, i) => {
            const A = a.a === g.racine ? { x: 0, y: 0 } : parCle[a.a]
            const B = a.b === g.racine ? { x: 0, y: 0 } : parCle[a.b]
            if (!A || !B) return null
            return <line key={i} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="var(--line)" stroke-width="1" />
          })}

          <rect x="-27" y="-27" width="54" height="54" fill="var(--main)" />
          <text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-size="13" fill="var(--bg)">
            {depart.kind === 'person' ? ini(centre.name) : depart.kind === 'place' ? '◻' : '◆'}
          </text>

          {cartes.map(n => (
            <g key={n.cle} data-noeud style="cursor:pointer" onClick={() => app.select('person', n.id)}>
              <rect
                x={n.x - n.larg / 2} y={n.y - n.haut / 2}
                width={n.larg} height={n.haut}
                fill="var(--bg)" stroke="var(--line)"
              />
              {n.lignes.map((l, j) => (
                <text key={j} x={n.x} y={n.y - n.haut / 2 + 15 + j * H_LIGNE} text-anchor="middle" font-size="11" fill="var(--text)">{l}</text>
              ))}
              <text x={n.x} y={n.y + n.haut / 2 - 6} text-anchor="middle" font-size="9" letter-spacing=".06em" fill="var(--sub)">{n.relation}</text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}
