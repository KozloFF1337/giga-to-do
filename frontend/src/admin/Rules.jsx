import { useState } from 'react';
import { date } from '../api.js';
import { competency } from '../competencies.js';
import { useSection } from '../mock/server.js';
import { Panel } from '../ui.jsx';

export function Rules({ boardId, notify }) {
  const [rules, setRules] = useSection('rules'), [edit, setEdit] = useState(null), { name } = competency(boardId);
  const own = rules.filter(r => r.scope === 'all' || r.scope === boardId), current = own.find(r => r.id === edit) ?? {};
  const update = (id, patch) => setRules(list => list.map(r => r.id === id ? { ...r, ...patch } : r));
  function submit(e) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)), at = new Date().toISOString();
    if (edit === 'new') setRules([...rules, { ...f, id: crypto.randomUUID(), active: true, revisions: [{ at, text: 'Правило создано' }] }]);
    else update(edit, { ...f, revisions: [...current.revisions, { at, text: 'Правило изменено' }] });
    setEdit(null); notify('Мок: правило сохранено в этом браузере, агенты его пока не получают');
  }
  const form = <form key={edit} className="fold" onSubmit={submit}><label className="field">Название<input name="title" defaultValue={current.title} required /></label><label className="field">Формулировка<textarea name="text" defaultValue={current.text} required /></label>
    <div className="form-grid"><label className="field">Адресат<select name="audience" defaultValue={current.audience}>{['любой роли', 'исполнителю', 'критику', 'валидатору'].map(a => <option key={a}>{a}</option>)}</select></label><label className="field">Область<select name="scope" defaultValue={current.scope ?? boardId}><option value={boardId}>{name}</option><option value="all">все компетенции</option></select></label></div>
    <label className="field">Исключения<input name="except" defaultValue={current.except ?? 'нет'} required /></label>
    <div className="actions"><button type="button" className="secondary" onClick={() => setEdit(null)}>Отменить</button><button>Сохранить правило</button></div></form>;
  return <Panel eyebrow="ПРАВИЛА АГЕНТОВ" title={`Правила компетенции ${name}`} mock>
    <p className="muted">Правила на будущие задачи. Обычные создаются здесь и действуют сразу; правила из PR ревьюер просит сформулировать в обсуждении, и они вступают в силу после явного ответа ревьюера. Снятая галочка «применяется» отключает правило и сохраняет его историю, удаление убирает правило вместе с ней.</p>
    <dl className="numbers start"><div><dt>применяются</dt><dd>{own.filter(r => r.active).length}</dd></div><div><dt>не применяются</dt><dd>{own.filter(r => !r.active).length}</dd></div><div><dt>предложено</dt><dd>0</dd></div></dl>
    {edit === 'new' ? form : <button className="secondary small" onClick={() => setEdit('new')}>Новое правило</button>}
    <div className="rules"><p className="eyebrow">ОБЫЧНЫЕ ПРАВИЛА</p><h3>Созданные в интерфейсе</h3>
      {own.map(r => r.id === edit ? <div key={r.id}>{form}</div> : <article className="rule" key={r.id}>
        <div className="rule-actions"><button className="secondary small" onClick={() => setEdit(r.id)}>Править</button><button className="danger small" onClick={() => confirm(`Удалить правило «${r.title}»?`) && setRules(rules.filter(x => x.id !== r.id))}>🗑 Удалить</button></div>
        <p className="eyebrow">ПРАВИЛО АГЕНТОВ · создано в интерфейсе</p><p><span className={`badge ${r.active ? 'green' : ''}`}>{r.active ? 'Действует для новых задач' : 'Не применяется'}</span> <span className="badge">редакция {r.revisions.length}</span></p>
        <label className="check"><input type="checkbox" checked={r.active} onChange={e => update(r.id, { active: e.target.checked })} /> применяется</label>
        <h3>{r.title}</h3><p className="prose">{r.text}</p>
        <dl className="facts">{[['Адресат', r.audience], ['Область', r.scope === 'all' ? 'все компетенции' : competency(r.scope).name], ['Исключения', r.except], ['Откуда', 'правило создано в интерфейсе администратора'], ['Кто попросил', 'человек'], ['Кто подтвердил', 'подтверждение не требуется'], ['Действует с', date(r.revisions[0].at)], ['Применено к задачам', 'ещё не применялось']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <details><summary>История редакций ({r.revisions.length})</summary>{r.revisions.map((x, i) => <p className="muted" key={i}>{date(x.at)} · {x.text}</p>)}</details></article>)}
      {!own.length && <p className="empty">Правил пока нет</p>}</div>
    <div className="rules"><p className="eyebrow">ПРАВИЛА ИЗ PR</p><h3>Из обсуждений участников</h3><p className="empty">Правил из обсуждений PR для этой компетенции ещё нет</p></div>
  </Panel>;
}
