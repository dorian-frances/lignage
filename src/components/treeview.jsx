import { life } from '../util.js'
import { layoutTree, treePaths, NODE_W } from '../tree.js'
import { ChampLibreView } from './champlibre.jsx'

// Deux lectures des mêmes données : la hiérarchie répond à « qui descend de
// qui », le champ libre à « comment la famille tient-elle ensemble ». D'où un
// mode plutôt qu'une vue de plus.
function Entete({ app, legende }) {
  const mode = app.state.modeArbre
  return (
    <div style="display:flex;align-items:baseline;gap:14px;margin-bottom:6px;flex-wrap:wrap">
      <h1 style="margin:0;font-size:24px;font-weight:500;letter-spacing:-.02em">arbre</h1>
      <span style="display:flex;gap:10px">
        {[['hierarchie', 'hiérarchie'], ['libre', 'champ libre']].map(([cle, label]) => (
          <span
            key={cle}
            data-on={mode === cle ? '1' : null}
            onClick={() => app.setModeArbre(cle)}
            style="cursor:pointer;font-size:11px;color:var(--sub)"
          >{label}</span>
        ))}
      </span>
      <span style="font-size:11px;color:var(--sub)">{legende}</span>
    </div>
  )
}

export function TreeView({ app }) {
  const S = app.state

  if (S.modeArbre === 'libre') {
    return (
      <div style="padding:26px 32px 40px;height:calc(100% - 66px);display:flex;flex-direction:column">
        <Entete app={app} legende="aucune rangée imposée — les liens seuls décident" />
        <div style="flex:1;margin-top:20px;min-height:0">
          <ChampLibreView app={app} />
        </div>
      </div>
    )
  }
  // Les dates viennent des événements : sans cela le départage chronologique
  // de la mise en page serait inerte pour toute fiche saisie dans l'app.
  const { pos, generations, width, height } = layoutTree(S.people.map(p => app.dated(p)), {
    parentsOf: (id) => app.parents(id),
    childrenOf: (id) => app.children(id),
    spousesOf: (id) => app.partners(id)
  })

  const hov = S.hover
  const lit = new Set()
  if (hov) {
    lit.add(hov)
    app.parents(hov).forEach(i => lit.add(i))
    app.children(hov).forEach(i => lit.add(i))
    app.partners(hov).forEach(i => lit.add(i))
    app.siblings(hov).forEach(i => lit.add(i))
  }
  const isLit = (id) => lit.has(id)
  const dimOf = (id) => hov && !lit.has(id) ? '1' : null

  const paths = treePaths(pos, S.events, { curved: false, isLit, hover: hov })

  return (
    <div style="padding:26px 32px 60px">
      <Entete app={app} legende={`${generations} génération${generations > 1 ? 's' : ''} · dérivé des événements de type naissance et mariage`} />
      <div style={`position:relative;width:${width}px;height:${height}px;margin-top:26px`}>
        <svg width={width} height={height} style="position:absolute;inset:0;overflow:visible">
          {paths.map((p, i) => <path key={i} d={p.d} fill="none" stroke="var(--line)" stroke-width="1" data-dim={p.dim} />)}
        </svg>
        {S.people.filter(p => pos[p.id]).map(p => {
          const selected = S.sel.kind === 'person' && S.sel.id === p.id
          // Complétude du dossier : repérer d'un coup d'œil les fiches à
          // creuser, et savoir quoi y chercher sans quitter l'arbre.
          const { pct, manquants } = app.completude(p)
          return (
            <div
              key={p.id}
              data-row
              data-dim={dimOf(p.id)}
              data-active={selected ? '1' : null}
              onClick={() => app.select('person', p.id)}
              onMouseEnter={() => app.setState({ hover: p.id })}
              onMouseLeave={() => app.setState({ hover: null })}
              style={`position:absolute;left:${pos[p.id].x}px;top:${pos[p.id].y}px;width:${NODE_W}px;height:64px;padding:10px 12px;cursor:pointer;border:1px solid var(--line);border-left:2px solid ${selected ? 'var(--main)' : 'var(--line)'};background:var(--bg);display:flex;flex-direction:column;justify-content:center;gap:3px;overflow:hidden`}
              title={`${p.name}${p.job ? ' · ' + p.job : ''}\ndossier ${pct} % — ${manquants.length ? 'manque : ' + manquants.join(', ') : 'complet'}`}
            >
              {/* La complétude borde le bas de la carte, hors du flux : le nom
                  conserve ainsi toute la largeur. */}
              <span style={`position:absolute;left:0;bottom:0;height:2px;width:${pct}%;background:var(--main);opacity:${pct === 100 ? '.9' : '.35'}`}></span>
              <span style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{p.name}</span>
              {/* Une profession longue passerait sur deux lignes et chasserait le
                  nom hors du cadre, dont la hauteur est fixe : on tronque. Le
                  pourcentage se réserve sa place à droite — c'est la ligne de vie
                  qui cède, jamais le nom. */}
              <div style="display:flex;align-items:baseline;gap:6px">
                <span style="flex:1;min-width:0;font-size:10px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{life(app.dated(p))}{p.job ? ' · ' + p.job : ''}</span>
                <span style={`flex:0 0 auto;font-size:9px;color:${pct === 100 ? 'var(--main)' : 'var(--sub)'}`}>{pct}%</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
