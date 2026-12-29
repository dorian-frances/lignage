import { useState } from 'preact/hooks'
import * as M from '../model.js'
import { quand, dateLongue, age, focusRef } from '../util.js'
import { Signe } from './signes.jsx'
import { Situer } from './situer.jsx'
import { estSitue } from '../migrations.js'

// Un texte que l'on corrige en cliquant dessus, ou avec ↵ pour le nom.
function Editable({ app, kind, id, champ, valeur, vide, classe }) {
  const ouvert = app.state.edition === champ
  const [v, setV] = useState(valeur || '')
  if (!ouvert) {
    return <button class={`editable ${classe || ''}`} data-vide={valeur ? null : '1'} onClick={() => { setV(valeur || ''); app.setState({ edition: champ }) }}>{valeur || vide}</button>
  }
  return (
    <input ref={focusRef} class={`editable ${classe || ''}`} value={v} aria-label={champ} onInput={(e) => setV(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
        if (e.key === 'Escape') { e.stopPropagation(); app.setState({ edition: null }) }
      }}
      onBlur={() => { if (app.state.edition === champ) app.corriger(kind, id, champ, v) }} />
  )
}

// Le post-it « à vérifier » : un doute en texte libre, sur n'importe quelle fiche.
function Doute({ app, kind, id, texte }) {
  const ouvert = app.state.edition === 'doute'
  const [v, setV] = useState(texte || '')
  const ouvrir = () => app.setState({ edition: 'doute' })
  if (!ouvert) {
    return texte
      ? <button class="postit" onClick={() => { setV(texte); ouvrir() }} title="Modifier (V)"><b>À vérifier</b>{texte}</button>
      : <button class="ajouter" onClick={() => { setV(''); ouvrir() }}>Noter un doute <kbd>V</kbd></button>
  }
  return (
    <label class="postit"><b>À vérifier</b>
      <textarea ref={focusRef} rows="3" value={v} placeholder="Ce dont tu doutes, et pourquoi" onInput={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur() }
          if (e.key === 'Escape') { e.stopPropagation(); setV(texte || ''); app.setState({ edition: null }) }
        }}
        onBlur={() => { if (app.state.edition === 'doute') app.corriger(kind, id, 'doute', v) }} />
      <small>↵ pour garder, champ vide pour lever le doute</small>
    </label>
  )
}

function Gens({ app, ids }) {
  const { couleurDe } = app.disposition().familles
  return ids.map(id => {
    const p = app.P(id)
    return p && <button key={id} class="personne" style={couleurDe[id] ? `--encre:var(--f${couleurDe[id]})` : null} onClick={() => app.choisir('person', id)}><i />{p.name}</button>
  })
}

const Ajouter = ({ app, action, touche, children }) => (
  <button class="ajouter" onClick={() => app.faire(action)}>{children} <kbd>{touche}</kbd></button>
)

function Personne({ app, id }) {
  const S = app.state
  const p = app.P(id)
  if (!p) return null
  const v = app.dated(p)
  const e = M.sexeDe(S, id) === 'f' ? 'e' : M.sexeDe(S, id) === 'h' ? '' : '·e'
  const lieu = (l) => { const x = app.L(l); return x ? <> à <button class="lien" onClick={() => app.choisir('place', l)}>{x.name}</button></> : null }
  const parents = M.parentsOf(S, id), unions = M.partnersOf(S, id), enfants = M.childrenOf(S, id), fratrie = M.siblingsOf(S, id)
  const evs = M.eventsOf(S, id)
  const { pct, manquants } = M.completude(S, p, app.vitals())
  const pistes = M.aChercher(manquants)
  const a = age(v), mort = M.decesDe(S, id)
  return (
    <>
      <Editable app={app} kind="person" id={id} champ="name" valeur={p.name} classe="grand" />
      <Editable app={app} kind="person" id={id} champ="job" valeur={p.job} vide="Ajouter un métier" />
      <p class="recit">
        {v.birth || v.bp ? <>Né{e} {quand(v.birth)}{lieu(v.bp)}{!v.death && !mort && a !== '—' ? `, ${a}` : ''}.</> : <>Naissance inconnue.</>}
        {mort && <><br />Mort{e} {v.death ? quand(v.death) : 'à une date inconnue'}{lieu(v.dp)}{v.death && a !== '—' ? `, à ${a}` : ''}.</>}
        {mort && !v.death && /^Date : /.test(mort.note || '') && <> {mort.note.match(/^Date : ([^.]*)/)[1].replace(/^./, c => c.toUpperCase())}.</>}
      </p>

      {app.anomalies().filter(x => x.personId === id).map((x, i) => <p key={i} class="avis erreur">{x.message}</p>)}
      <Doute app={app} kind="person" id={id} texte={p.doute} />
      {M.doutesDe(S, id).filter(d => d.kind === 'event').map(d => (
        <button key={d.id} class="postit" onClick={() => app.choisir('event', d.id)}><b>{d.nom}</b>{d.texte}</button>
      ))}

      <dl>
        <dt>Parents</dt>
        <dd><Gens app={app} ids={parents} />{parents.length < 2 && <Ajouter app={app} action="parents" touche="P">{parents.length ? 'Ajouter l’autre parent' : 'Ajouter les parents'}</Ajouter>}</dd>
        {fratrie.length > 0 && <><dt>Fratrie</dt><dd><Gens app={app} ids={fratrie} /></dd></>}
        <dt>{unions.length > 1 ? 'Unions' : 'Union'}</dt>
        <dd><Gens app={app} ids={unions} /><Ajouter app={app} action="mariage" touche="M">Ajouter un mariage</Ajouter></dd>
        <dt>Enfants</dt>
        <dd><Gens app={app} ids={enfants} /><Ajouter app={app} action="enfant" touche="E">Ajouter un enfant</Ajouter></dd>
      </dl>

      <h3>Sa vie</h3>
      <Evenements app={app} evs={evs} />

      <div class="dossier">
        <div class="barre"><i style={`width:${pct}%`} /></div>
        <p>Dossier complet à {pct} %.{pistes.length > 0 && ` À chercher : ${pistes.join(', ')}.`}</p>
      </div>
      <button class="lien danger" onClick={() => app.faire('supprimer')}>Retirer de l’arbre <kbd>⌫</kbd></button>
    </>
  )
}

function Evenements({ app, evs }) {
  if (!evs.length) return <p class="discret">Aucun événement.</p>
  return (
    <ol class="vie">
      {evs.map(e => (
        <li key={e.id}>
          <button onClick={() => app.choisir('event', e.id)}>
            <Signe nom={e.type} taille={20} />
            <span><b>{e.title}</b><small>{dateLongue(e.date) || 'date inconnue'}</small></span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function Evenement({ app, id }) {
  const e = app.E(id)
  if (!e) return null
  const l = app.L(e.place)
  const roles = [...new Set(e.parts.map(p => p[1]))]
  return (
    <>
      <div class="type"><Signe nom={e.type} taille={26} />{e.type.charAt(0).toUpperCase() + e.type.slice(1)}</div>
      <h2>{e.title}</h2>
      <p class="recit">{e.date ? quand(e.date).replace(/^./, c => c.toUpperCase()) : 'Date inconnue'}{l && <>{e.date ? ' à ' : ', '}<button class="lien" onClick={() => app.choisir('place', l.id)}>{l.name}</button></>}.</p>
      {app.anomalies().filter(x => x.eventId === id).map((x, i) => <p key={i} class="avis erreur">{x.message}</p>)}
      <Doute app={app} kind="event" id={id} texte={e.doute} />
      <dl>
        {roles.map(r => <><dt key={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</dt><dd><Gens app={app} ids={e.parts.filter(p => p[1] === r).map(p => p[0])} /></dd></>)}
      </dl>
      {e.note && <p class="note">{e.note}</p>}
      {e.source && <p class="discret">Source : {e.source}</p>}
      <div class="actions">
        <button class="plein" onClick={() => app.rouvrir(id)}>Modifier<kbd>↵</kbd></button>
        <button class="lien danger" onClick={() => app.faire('supprimer')}>Supprimer <kbd>⌫</kbd></button>
      </div>
    </>
  )
}

function Lieu({ app, id }) {
  const [corrige, setCorrige] = useState(false)
  const l = app.L(id)
  if (!l) return null
  const evs = app.state.events.filter(e => e.place === id).sort(M.parDate)
  return (
    <>
      <Editable app={app} kind="place" id={id} champ="name" valeur={l.name} classe="grand" />
      <Editable app={app} kind="place" id={id} champ="region" valeur={l.region === 'à compléter' ? '' : l.region} vide="Ajouter la région, le pays" />
      {estSitue(l) && !corrige
        ? <p class="discret">Placé sur la carte. <button class="lien" onClick={() => setCorrige(true)}>Déplacer</button></p>
        : <Situer app={app} lieu={l} apres={() => setCorrige(false)} />}
      <Doute app={app} kind="place" id={id} texte={l.doute} />
      <h3>Ce qui s’est passé ici</h3>
      <Evenements app={app} evs={evs} />
      {!evs.length && <button class="lien danger" onClick={() => app.faire('supprimer')}>Supprimer ce lieu <kbd>⌫</kbd></button>}
    </>
  )
}

export function Fiche({ app }) {
  const { kind, id } = app.state.sel
  const Contenu = { person: Personne, event: Evenement, place: Lieu }[kind]
  return (
    <aside class="feuille fiche">
      <button class="fermer" onClick={() => app.setState({ sel: null })} aria-label="Fermer la fiche">×</button>
      <Contenu app={app} id={id} />
    </aside>
  )
}
