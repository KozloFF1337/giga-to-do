import { useEffect, useId, useRef, useState } from 'react';
import { safeUrl } from './api.js';
import { COMPETENCIES, columnNames, competency } from './competencies.js';

const ICONS = {
  board: <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="10" rx="1.5" /><rect x="17" y="4" width="4" height="13" rx="1.5" /></>,
  progress: <><circle cx="5" cy="6" r="2" /><circle cx="19" cy="6" r="2" /><circle cx="15" cy="18" r="2" /><path d="M7 6h10M5 8c0 7 3 10 8 10" /></>,
  office: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h2M14 7h2M8 11h2M14 11h2M10 21v-5h4v5" /></>,
  stats: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  compare: <path d="M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z" />,
  admin: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  agents: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></>,
  chats: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
  skills: <path d="M12 3l2.6 5.6 6 .7-4.5 4.2 1.2 6L12 16.5l-5.3 3 1.2-6L3.400 9.300l6-.7z" />,
  repeat: <><path d="M4 11a7 7 0 0 1 12-4l3 3M20 13a7 7 0 0 1-12 4l-3-3" /><path d="M19 5v5h-5M5 19v-5h5" /></>,
  clip: <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 4.8 4.8L9.5 17a1.7 1.7 0 0 1-2.4-2.4L15 7" />,
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></>,
  archive: <><rect x="4" y="4" width="16" height="5" rx="1" /><path d="M5 9v11h14V9M10 13h4" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />
};
export function Icon({ name, size = 18 }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;
}
export function Field({ label, name, value = '', area, ...props }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{area
    ? <textarea id={id} name={name} defaultValue={value} {...props} />
    : <input id={id} name={name} defaultValue={value} {...props} />}</div>;
}
export function Select({ label, name, value, children, ...props }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} name={name} defaultValue={value} {...props}>{children}</select></div>;
}
export function Links({ links = [] }) {
  return (links || []).map((link, index) => { const url = safeUrl(link.url); return url ? <p key={index}><a href={url} target="_blank" rel="noopener noreferrer">{link.title || link.url} ↗</a> {link.description}</p> : null; });
}
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog id="dialog" ref={ref} onCancel={e => { e.preventDefault(); close(); }} onClose={close}>
    <div className="modal-head"><h2>{title}</h2><button type="button" className="close" onClick={close} aria-label="Закрыть"><Icon name="close" size={20} /></button></div>
    <div className="modal-body">{children}</div>
  </dialog>;
}
export function Dependencies({ options, selected = [], exclude }) {
  const [search, setSearch] = useState('');
  return <fieldset className="dependency-picker"><legend>Начать после завершения задач</legend>
    <p className="muted">Задачи любой компетенции должны перейти в Done. Пока они не готовы, очередь продолжает работу.</p>
    <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Найти задачу…" aria-label="Поиск задач-зависимостей" />
    <div className="dependency-options">{options.filter(t => t.id !== exclude).map(t => <label key={t.id} className="check" hidden={!t.title.toLocaleLowerCase().includes(search.toLocaleLowerCase())}>
      <input type="checkbox" name="dependencyIds" value={t.id} defaultChecked={selected.includes(t.id)} />
      <span>{t.title}<small>{competency(t.boardId).name} · {columnNames[t.stage]}</small></span>
    </label>)}{!options.some(t => t.id !== exclude) && <p className="muted">Пока нет других задач</p>}</div>
  </fieldset>;
}
export function DependencyBadge({ task, options }) {
  const ids = task.dependencyIds || [];
  if (!ids.length) return null;
  const waiting = ids.filter(id => options.find(t => t.id === id)?.stage !== 'Done').length;
  return <span className={`badge ${waiting ? 'amber' : 'green'}`}>{waiting ? `Ждёт ${waiting} ${{ one: 'задачу', few: 'задачи' }[new Intl.PluralRules('ru').select(waiting)] ?? 'задач'}` : 'Зависимости выполнены'}</span>;
}

// Marks a panel that works on invented data in this browser instead of the server.
export function MockMark({ children = 'мок' }) { return <span className="mock-mark" title="Этого в бэкенде пока нет: данные выдуманы и хранятся только в этом браузере">{children}</span>; }
export function Panel({ eyebrow, title, mock, aside, className = '', children }) {
  return <section className={`panel ${className}`}><div className="panel-head"><div>{eyebrow && <p className="eyebrow">{eyebrow}{mock && <MockMark />}</p>}<h2>{title}{!eyebrow && mock && <MockMark />}</h2></div>{aside}</div>{children}</section>;
}
// Chip in the competency's own colour.
export function CompetencyBadge({ id }) { return <span className="badge competency" data-tone={id}><CompetencyLabel id={id} /></span>; }
export function CompetencyLabel({ id }) { const c = competency(id); return <><span className="emoji" aria-hidden="true">{c.icon}</span>{c.name}</>; }
// `selected` is a list for the board and progress filters or one id for the administration tabs.
export function CompetencyBar({ selected, onToggle, label, className = '', children }) {
  return <div className={`competencies ${className}`} role="group" aria-label={label}>{COMPETENCIES.map(c => {
    const on = Array.isArray(selected) ? selected.includes(c.id) : selected === c.id;
    return <button type="button" key={c.id} data-board={c.id} data-tone={c.id} className={on ? 'active' : ''} aria-pressed={on} onClick={() => onToggle(c.id)}><CompetencyLabel id={c.id} /></button>;
  })}{children}</div>;
}
export const toggleIn = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
