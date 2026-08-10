// Molécules — compositions d'atomes récurrentes dans les vues.

import { SectionLabel } from './atoms.jsx'

// Champ de formulaire : label de section + input souligné (panneau, picker…).
// `inputRef` : callback-ref optionnelle (ex. focus au montage).
export const LabeledInput = ({ label, children, style = '', inputRef, ...input }) => (
  <div>
    <SectionLabel style="display:block;margin-bottom:7px">{label}</SectionLabel>
    <input ref={inputRef} {...input} style={`width:100%;border-bottom:1px solid var(--line);padding-bottom:6px;font-size:13px;${style}`} />
    {children}
  </div>
)

// Paire supprimer / annuler affichée à la place d'une action destructive.
export const InlineConfirm = ({ onConfirm, onCancel, label = 'supprimer', size = 10 }) => (
  <span style="display:flex;gap:8px;align-items:center">
    <span onClick={onConfirm} style={`font-size:${size}px;color:var(--err);cursor:pointer`}>{label}</span>
    <span onClick={onCancel} style={`font-size:${size}px;color:var(--sub);cursor:pointer`}>annuler</span>
  </span>
)

// Rangée d'action secondaire en pointillés : « + rattacher… », « + créer… ».
export const DashedAction = ({ children, style = '', ...props }) => (
  <div data-row style={`padding:11px 10px;border:1px dashed var(--line);color:var(--sub);font-size:11px;cursor:pointer;display:flex;gap:8px;align-items:center;${style}`} {...props}>
    <span style="color:var(--main)">+</span>
    <span style="flex:1">{children}</span>
  </div>
)
