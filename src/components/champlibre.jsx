import { useState, useRef } from 'preact/hooks'
import { aretesFamille, layoutChampLibre, zoomer, versRepere, ZOOM_MIN, ZOOM_MAX } from '../champlibre.js'
import { wrapLabel } from '../util.js'

const CAR = 16
const LARG_CAR = 6.7
const H_LIGNE = 13
const SEUIL_GLISSE = 4   // en deçà, on considère que c'est un clic, pas un déplacement

export function ChampLibreView({ app }) {
  const S = app.state
  const aretes = aretesFamille(S)
  const { pos, articulations } = layoutChampLibre(S.people, aretes)

  // Le cadrage se réinitialise dès que l'arbre change : conserver un zoom
  // calculé pour d'autres données montrerait du vide.
  const signature = `${S.tree?.id}:${S.people.length}:${S.events.length}`
  const [vue, setVue] = useState({ signature: null, cadre: null })
  const glisse = useRef({ actif: false, bouge: false })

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
  const base = {
    x: x0, y: y0,
    w: Math.max(...bornes.map(b => b[2])) + 20 - x0,
    h: Math.max(...bornes.map(b => b[3])) + 20 - y0
  }
  const cadre = vue.signature === signature && vue.cadre ? vue.cadre : base
  const poser = (c) => setVue({ signature, cadre: c })
  const grossissement = base.w / cadre.w

  const molette = (e) => {
    e.preventDefault()
    const p = versRepere(cadre, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY)
    poser(zoomer(cadre, p, e.deltaY > 0 ? 1.15 : 1 / 1.15, base))
  }

  const parBoutons = (facteur) => {
    poser(zoomer(cadre, { x: cadre.x + cadre.w / 2, y: cadre.y + cadre.h / 2 }, facteur, base))
  }

  const debutGlisse = (e) => {
    glisse.current = {
      actif: true, bouge: false,
      x: e.clientX, y: e.clientY, cadre,
      echelle: versRepere(cadre, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY).echelle
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const pendantGlisse = (e) => {
    const g = glisse.current
    if (!g.actif) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.bouge && Math.hypot(dx, dy) < SEUIL_GLISSE) return
    g.bouge = true
    poser({ ...g.cadre, x: g.cadre.x - dx / g.echelle, y: g.cadre.y - dy / g.echelle })
  }

  const finGlisse = (e) => {
    glisse.current.actif = false
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }

  // Un déplacement ne doit pas se solder par une sélection.
  const choisir = (id) => { if (!glisse.current.bouge) app.select('person', id) }

  const hov = S.hover
  const lie = new Set()
  if (hov) {
    lie.add(hov)
    aretes.forEach(({ a, b }) => { if (a === hov) lie.add(b); if (b === hov) lie.add(a) })
  }

  const bouton = 'cursor:pointer;font-size:11px;color:var(--sub);padding:2px 7px;background:var(--subalt)'

  return (
    <div style="height:100%;display:flex;flex-direction:column">
      <div style="border:1px solid var(--line);background:var(--subalt);flex:1;min-height:520px;position:relative;overflow:hidden">
        <svg
          viewBox={[cadre.x, cadre.y, cadre.w, cadre.h].join(' ')}
          preserveAspectRatio="xMidYMid meet"
          width="100%" height="100%"
          style={`display:block;touch-action:none;cursor:${glisse.current.actif ? 'grabbing' : 'grab'}`}
          onWheel={molette}
          onPointerDown={debutGlisse}
          onPointerMove={pendantGlisse}
          onPointerUp={finGlisse}
          onPointerCancel={finGlisse}
        >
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
                onClick={() => choisir(n.id)}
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

        <div style="position:absolute;right:10px;top:10px;display:flex;gap:6px;align-items:center">
          <span style="font-size:10px;color:var(--sub);margin-right:2px">{Math.round(grossissement * 100)} %</span>
          <span onClick={() => parBoutons(1.35)} title="dézoomer" style={bouton}>−</span>
          <span onClick={() => parBoutons(1 / 1.35)} title="zoomer" style={bouton}>+</span>
          <span onClick={() => poser(base)} title="revoir tout l'arbre" style={bouton}>ajuster</span>
        </div>
      </div>

      <div style="display:flex;gap:20px;align-items:center;margin-top:10px;font-size:10px;color:var(--sub);flex-wrap:wrap">
        <span style="display:flex;gap:7px;align-items:center">
          <span style="width:14px;height:10px;border:2px solid var(--main);display:inline-block"></span>
          point d'articulation — son retrait couperait l'arbre en deux
        </span>
        <span style="display:flex;gap:7px;align-items:center">
          <span style="width:16px;height:2px;background:var(--sub);display:inline-block"></span>
          union
        </span>
        <span>molette pour zoomer · glisser pour déplacer</span>
      </div>
    </div>
  )
}
