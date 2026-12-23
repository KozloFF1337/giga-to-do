import { useId, useState } from 'react';

// Text with its own Save / Cancel pair. `extra` gets the current draft state for additional buttons.
export function TextFile({ label, value, onSave, saveLabel = 'Сохранить', mono, changed = false, rows, children, extra }) {
  const id = useId(), [draft, setDraft] = useState(value), dirty = draft !== value || changed;
  return <><label className="text-label" htmlFor={id}>{label}</label>
    <textarea id={id} className={mono ? 'mono' : ''} rows={rows ?? 7} value={draft} spellCheck={false} onChange={e => setDraft(e.target.value)} />
    {children}
    <div className="actions start"><button type="button" disabled={!dirty || !draft.trim()} onClick={() => onSave(draft)}>{saveLabel}</button><button type="button" className="secondary" disabled={!dirty} onClick={() => { setDraft(value); onSave(null); }}>Отменить</button>{extra?.(setDraft)}</div></>;
}
