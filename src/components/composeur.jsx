import { useState, useRef, useEffect } from 'preact/hooks'
import { occuper, personneNouvelle, obstacle, dateComprise, titreAuto } from '../brouillon.js'
import { PLACES, life, lireDate } from '../util.js'
import { Signe } from './signes.jsx'

const norm = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Un champ au fil de la phrase, avec ses suggestions. ↑ ↓ pour parcourir, ↵ ou ⇥
// pour retenir : on remplit un acte entier sans quitter le clavier.
function Blanc({ nom, valeur, indice, options, onTexte, onVider, focus, auto, erreur, dessous, large }) {
  const [ouvert, setOuvert] = useState(false)
  const [i, setI] = useState(0)
  const ref = useRef()
  useEffect(() => { if (focus) { ref.current.focus(); ref.current.select() } }, [focus])
  const opts = ouvert ? options : []
  const retenir = (o) => { o.faire(); setOuvert(false); setI(0) }
  return (
    <span class="blanc" data-large={large ? '1' : null}>
      <input
        ref={ref} name={nom} value={valeur} placeholder={indice} autocomplete="off" spellcheck={false} aria-label={indice}
        aria-invalid={erreur || undefined} data-auto={auto ? '1' : null}
        onInput={(e) => { onTexte(e.target.value); setOuvert(true); setI(0) }}
        onFocus={(e) => e.target.select()}
        onBlur={() => setOuvert(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && ouvert && opts.length) { e.stopPropagation(); setOuvert(false); return }
          if (e.key === 'Backspace' && onVider) { e.preventDefault(); onVider(); setOuvert(true); return }
          if (!opts.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % opts.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + opts.length) % opts.length) }
          else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); retenir(opts[i]); suivant(e.target) }
          else if (e.key === 'Tab' && !e.shiftKey) retenir(opts[i])
        }}
      />
      {dessous && <small class="compris">{dessous}</small>}
      {opts.length > 0 && (
        <span class="suggestions" role="listbox">
          {opts.map((o, k) => (
            <span key={o.cle} role="option" aria-selected={k === i} onMouseEnter={() => setI(k)} onMouseDown={(e) => { e.preventDefault(); retenir(o); suivant(ref.current) }}>
              {o.creer && <i>+</i>}<span>{o.texte}</span>{o.detail && <small>{o.detail}</small>}
            </span>
          ))}
        </span>
      )}
    </span>
  )
}

// Passe au prochain champ vide de la phrase.
function suivant(input) {
  setTimeout(() => {
    const tous = [...input.closest('.composeur').querySelectorAll('.phrase input')]
    const k = tous.indexOf(input)
    const cible = tous.slice(k + 1).find(x => !x.value) || tous[k + 1]
    if (cible) cible.focus()
  }, 0)
}

export function Composeur({ app }) {
  const S = app.state, b = S.brouillon
  const [textes, setTextes] = useState({})
  const [temoin, setTemoin] = useState('')
  const ecrire = (k, v) => app.ecrireBrouillon(d => ({ ...d, [k]: v }))

  const pris = new Set([...Object.values(b.places).filter(Boolean), ...b.autres].map(p => p.id))
  const proposer = (texte, retenir) => {
    const t = texte.trim()
    if (!t) return []
    const trouves = S.people.filter(p => !pris.has(p.id) && norm(t).split(/\s+/).every(m => norm(p.name).includes(m))).slice(0, 5)
      .map(p => ({ cle: p.id, texte: p.name, detail: life(app.dated(p)), faire: () => retenir({ id: p.id, nom: p.name }) }))
    return S.people.some(p => norm(p.name) === norm(t)) ? trouves
      : [...trouves, { cle: '+', creer: true, texte: t, detail: 'nouvelle personne', faire: () => retenir(personneNouvelle(t)) }]
  }

  const Place = (role, indice) => {
    const p = b.places[role]
    const texte = textes[role] || ''
    return (
      <Blanc key={role} nom={role} indice={indice} valeur={p ? p.nom : texte} focus={b.focus === role}
        options={proposer(texte, (x) => { app.ecrireBrouillon(d => occuper(S, d, role, x)); setTextes(y => ({ ...y, [role]: '' })) })}
        onVider={p ? () => app.ecrireBrouillon(d => ({ ...d, places: { ...d.places, [role]: null } })) : null}
        onTexte={(v) => {
          // Retaper par-dessus une personne retenue la libère.
          if (p) app.ecrireBrouillon(d => ({ ...d, places: { ...d.places, [role]: null } }))
          setTextes(y => ({ ...y, [role]: v }))
        }} />
    )
  }

  const lieux = b.lieu.trim() ? S.places.filter(l => norm(l.name).includes(norm(b.lieu.trim())) && l.name !== b.lieu).slice(0, 5)
    .map(l => ({ cle: l.id, texte: l.name, detail: l.region === 'à compléter' ? '' : l.region, faire: () => ecrire('lieu', l.name) })) : []
  const Quand = <Blanc key="date" nom="date" indice="date" valeur={b.date} focus={b.focus === 'date'} options={[]} onTexte={(v) => ecrire('date', v)}
    erreur={lireDate(b.date) === null} dessous={dateComprise(b.date)} />
  const Ou = <Blanc key="lieu" nom="lieu" indice="lieu" valeur={b.lieu} options={lieux} onTexte={(v) => ecrire('lieu', v)} />

  // Un texte tapé mais pas retenu serait perdu en silence.
  const enSuspens = Object.entries(textes).find(([r, t]) => t.trim() && r in b.places && !b.places[r])
  const o = obstacle(b)
  const enregistrer = () => enSuspens
    ? app.dire(`Choisis « ${enSuspens[1].trim()} » dans la liste, ou valide avec ↵.`)
    : app.enregistrerBrouillon()

  return (
    <form class="composeur" onSubmit={(e) => { e.preventDefault(); enregistrer() }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); enregistrer() }
        // ↵ ne valide pas depuis la phrase tant qu'il reste une place à remplir.
        else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && (o || enSuspens)) { e.preventDefault(); suivant(e.target) }
      }}>
      <p class="phrase">
        <Signe nom={b.type} taille={30} />
        {b.type === 'naissance' ? <>Naissance de {Place('enfant', 'l’enfant')}, enfant de {Place('père', 'père')} et de {Place('mère', 'mère')}, </>
          : b.type === 'mariage' ? <>Mariage de {Place('époux', 'l’époux')} et {Place('épouse', 'l’épouse')}, </>
          : b.type === 'décès' ? <>Décès de {Place('défunt', 'la personne')}, </>
          : <>{titreAuto(b)}, </>}
        le {Quand} à {Ou}.
      </p>

      {b.reprise && <p class="avis">Cet événement était déjà sur le tableau : tu le complètes.</p>}

      <div class="details">
        {(b.type === 'mariage' || !PLACES[b.type] || b.autres.length > 0) && (
          <div class="temoins">
            {b.autres.map(p => (
              <button type="button" class="jeton" key={p.id} title="Retirer" onClick={() => ecrire('autres', b.autres.filter(x => x.id !== p.id))}>
                {p.nom} <small>{p.role}</small> ×
              </button>
            ))}
            <Blanc nom="temoin" indice={PLACES[b.type] ? 'ajouter un témoin' : 'ajouter une personne'} valeur={temoin}
              options={proposer(temoin, (x) => { app.ecrireBrouillon(d => ({ ...d, autres: d.autres.concat([{ ...x, role: PLACES[d.type] ? 'témoin' : 'sujet' }]) })); setTemoin('') })}
              onTexte={setTemoin} />
          </div>
        )}
        <label>Note<input value={b.note} onInput={(e) => ecrire('note', e.target.value)} placeholder="ce qu’on sait, ce qui reste à vérifier" /></label>
        <label>Source<input value={b.source} onInput={(e) => ecrire('source', e.target.value)} placeholder="acte, registre, témoignage" /></label>
        <label>Titre<input value={b.titre} onInput={(e) => ecrire('titre', e.target.value)} placeholder={titreAuto(b)} /></label>
      </div>

      <div class="actions">
        <button type="submit" class="plein" aria-disabled={!!o}>{b.existe ? 'Mettre à jour' : 'Ajouter au tableau'}<kbd>⌘↵</kbd></button>
        <button type="button" class="lien" onClick={() => app.setState({ brouillon: null })}>Abandonner <kbd>Échap</kbd></button>
        {o && lireDate(b.date) === null && <span class="avis erreur">{o}</span>}
      </div>
    </form>
  )
}
