import { aretesFamille, layoutChampLibre } from '../champlibre.js'
import { wrapLabel } from '../util.js'

const CAR = 16
const LARG_CAR = 6.7
const H_LIGNE = 13

export function ChampLibreView({ app }) {
  const S = app.state
  const aretes = aretesFamille(S)
  const { pos, articulations } = layoutChampLibre(S.people, aretes)

  if (!S.people.length) {
    return <div style="padding:26px 32px;color:var(--sub);font-size:12px">aucune personne pour l'instant</div>
  }

  const cartes = S.people.map(p => {
    const lignes = wrapLabel(p.name, CAR)
    return {
      id: p.id, lignes,
      x: pos[p.id].x, y: pos[p.id].y,
      larg: Math.max(...lignes.map(l => l.length)) * LARG_CAR + 16,
      haut: lignes.length * H_LIGNE + 12,
      pivot: articulations.has(p.id)
    }
  })
  const parId = Object.fromEntries(cartes.map(c => [c.id, c]))

  const bornes = cartes.map(n => [n.x - n.larg / 2, n.y - n.haut / 2, n.x + n.larg / 2, n.y + n.haut / 2])
  const x0 = Math.min(...bornes.map(b => b[0])) - 20
  const y0 = Math.min(...bornes.map(b => b[1])) - 20
  const vb = [x0, y0, Math.max(...bornes.map(b => b[2])) + 20 - x0, Math.max(...bornes.map(b => b[3])) + 20 - y0]

  const hov = S.hover
  const lie = new Set()
  if (hov) {
    lie.add(hov)
    aretes.forEach(({ a, b }) => { if (a === hov) lie.add(b); if (b === hov) lie.add(a) })
  }

  return (
    <div style="height:100%;display:flex;flex-direction:column">
      <div style="border:1px solid var(--line);background:var(--subalt);flex:1;min-height:520px">
        <svg viewBox={vb.join(' ')} preserveAspectRatio="xMidYMid meet" width="100%" height="100%">
          {aretes.map((a, i) => {
            const A = parId[a.a], B = parId[a.b]
            if (!A || !B) return null
            return (
              <line
                key={i} x1={A.x} y1={A.y} x2={B.x} y2={B.y}
                stroke="var(--line)" stroke-width={a.nature === 'union' ? 2 : 1}
                data-dim={hov && !(lie.has(a.a) && lie.has(a.b)) ? '1' : null}
              />
            )
          })}

          {cartes.map(n => {
            const choisi = S.sel.kind === 'person' && S.sel.id === n.id
            return (
              <g
                key={n.id}
                data-noeud
                data-dim={hov && !lie.has(n.id) ? '1' : null}
                style="cursor:pointer"
                onClick={() => app.select('person', n.id)}
                onMouseEnter={() => app.setState({ hover: n.id })}
                onMouseLeave={() => app.setState({ hover: null })}
              >
                <rect
                  x={n.x - n.larg / 2} y={n.y - n.haut / 2}
                  width={n.larg} height={n.haut}
                  fill={choisi ? 'var(--main)' : 'var(--bg)'}
                  stroke={n.pivot ? 'var(--main)' : 'var(--line)'}
                  stroke-width={n.pivot ? 2 : 1}
                />
                {n.lignes.map((l, j) => (
                  <text
                    key={j} x={n.x} y={n.y - n.haut / 2 + 15 + j * H_LIGNE}
                    text-anchor="middle" font-size="11"
                    fill={choisi ? 'var(--bg)' : 'var(--text)'}
                  >{l}</text>
                ))}
              </g>
            )
          })}
        </svg>
      </div>

      <div style="display:flex;gap:20px;align-items:center;margin-top:10px;font-size:10px;color:var(--sub)">
        <span style="display:flex;gap:7px;align-items:center">
          <span style="width:14px;height:10px;border:2px solid var(--main);display:inline-block"></span>
          point d'articulation — son retrait couperait l'arbre en deux
        </span>
        <span style="display:flex;gap:7px;align-items:center">
          <span style="width:16px;height:2px;background:var(--sub);display:inline-block"></span>
          union
        </span>
      </div>
    </div>
  )
}
