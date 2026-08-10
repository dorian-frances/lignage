// Atomes — briques de base du design (style Monkeytype).
// Convention : chaque atome accepte `style` pour ajuster le contexte sans casser sa base.

import { ini, hl } from '../util.js'

export const SectionLabel = ({ children, style = '' }) => (
  <span style={`font-size:10px;letter-spacing:.14em;color:var(--sub);${style}`}>{children}</span>
)

export const SectionHeader = ({ label, right, style = '' }) => (
  <div style={`display:flex;align-items:baseline;justify-content:space-between;${style}`}>
    <SectionLabel>{label}</SectionLabel>
    {right != null && <span style="font-size:10px;color:var(--sub)">{right}</span>}
  </div>
)

export const Tag = ({ children, color = 'var(--sub)', style = '' }) => (
  <span style={`font-size:10px;letter-spacing:.06em;color:${color};background:var(--subalt);padding:3px 8px;${style}`}>{children}</span>
)

export const Kbd = ({ children }) => (
  <span style="background:var(--subalt);padding:2px 6px;letter-spacing:.06em">{children}</span>
)

// Carré d'accent : puce du thème, marqueur de timeline…
export const Square = ({ size = 9, color = 'var(--main)' }) => (
  <span style={`width:${size}px;height:${size}px;background:${color};display:inline-block;flex:0 0 auto`}></span>
)

// Initiales d'une entité. Variantes : sidebar (20), participant (22), en-tête de fiche (64)…
export const Avatar = ({ name, size = 20, fontSize = 9, color = 'var(--sub)', bg = 'var(--subalt)' }) => (
  <span style={`width:${size}px;height:${size}px;flex:0 0 ${size}px;background:${bg};color:${color};font-size:${fontSize}px;display:flex;align-items:center;justify-content:center`}>{ini(name)}</span>
)

export const Logo = ({ size = 22, fontSize = 12 }) => (
  <span style={`display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;background:var(--main);color:var(--bg);font-weight:700;font-size:${fontSize}px;flex:0 0 auto`}>L</span>
)

export const Cursor = ({ fontSize }) => (
  <span style={`color:var(--main);animation:blink 1.1s steps(1) infinite${fontSize ? `;font-size:${fontSize}px` : ''}`}>_</span>
)

// Texte avec l'occurrence de `q` en surbrillance (autocomplétion, palette…).
export const Hl = ({ text, q }) => {
  const h = hl(text, q)
  return <>{h.a}<span style="color:var(--main)">{h.b}</span>{h.c}</>
}

// Action contextuelle : invisible tant que le data-row / data-hov parent n'est pas survolé.
export const Act = ({ style = '', ...props }) => (
  <span data-act style={`opacity:0;font-size:10px;color:var(--sub);${style}`} {...props} />
)

export const ProgressBar = ({ pct, width = 120 }) => (
  <div style={`width:${width}px;height:3px;background:var(--subalt)`}>
    <div style={`height:3px;background:var(--main);width:${Math.round(width * pct / 100)}px`}></div>
  </div>
)
