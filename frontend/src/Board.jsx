import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, date, days } from './api.js';
import { COLUMNS, columnNames, columnOf, columnTasks, isMockBoard, moveTask, pickTasks, queueOrder, selectionTitle } from './competencies.js';
import { readSection, writeSection } from './mock/server.js';
import { StaffAvatar } from './StaffAvatar.jsx';
import { CompetencyBadge, CompetencyBar, DependencyBadge, Icon, toggleIn } from './ui.jsx';

const PAGE = 50;
const EMPTY_COLUMN = { ToDo: 'Новые задачи появятся здесь', InWork: 'Сейчас никто не работает', AgentReview: 'Критику проверять нечего', InReview: 'От вас решений не ждут', Validation: 'На валидации пусто', Done: 'Готовых задач пока нет' };

// One board for all competencies: the choice above filters it, no choice means everything.
export default function Board({ slot, data, staff, selected, setSelected, openTask, setModal, refresh, notify, dragging }) {
  const [drag, setDrag] = useState(null), [shown, setShown] = useState({}), [removing, setRemoving] = useState(null);
  const moved = useRef(false);
  const tasks = useMemo(() => pickTasks(data.tasks, selected), [data.tasks, selected]);
  const schedules = pickTasks(data.schedules, selected);
  const count = column => tasks.filter(t => columnOf(t) === column).length;
  const person = task => staff.find(m => m.id === task.executorEmployeeId);
  const hidden = readSection('hidden').length;

  async function send(task, ids) {
    if (!ids) return;
    try { await api('tasks/reorder', 'POST', { boardId: task.boardId, stage: task.stage, ids }); } catch (error) { notify(error.message); }
    refresh();
  }
  function startDrag(e, task, column) {
    dragging.current = true; e.dataTransfer.setData('text/plain', task.id); e.dataTransfer.effectAllowed = 'move';
    setDrag({ task, column, ids: columnTasks(tasks, column).map(t => t.id) });
  }
  // Priority is set inside one competency: only its own cards react to the dragged one.
  function over(e, task, column) {
    if (!drag || column !== drag.column || task.boardId !== drag.task.boardId || task.id === drag.task.id) return;
    e.preventDefault();
    const ids = drag.ids.filter(id => id !== drag.task.id), box = e.currentTarget.getBoundingClientRect();
    ids.splice(ids.indexOf(task.id) + (e.clientY >= box.top + box.height / 2 ? 1 : 0), 0, drag.task.id);
    if (ids.join() !== drag.ids.join()) setDrag({ ...drag, ids });
  }
  function endDrag() { dragging.current = false; setDrag(null); }
  async function drop(e, column) {
    if (!drag || column !== drag.column) return;
    e.preventDefault(); moved.current = true; const { task, ids } = drag; endDrag();
    await send(task, queueOrder(data.tasks, task, ids));
  }
  function remove() {
    if (!confirm(`Убрать с доски задач: ${removing.length}? Это мок: из базы они не удаляются, их можно вернуть.`)) return;
    writeSection('hidden', [...readSection('hidden'), ...removing]); setRemoving(null); refresh(); notify('Мок: задачи скрыты в этом браузере. В базе они остались.');
  }
  async function scheduleAction(action, schedule) {
    try {
      if (action === 'edit') setModal({ type: 'schedule', boardId: schedule.boardId, schedule });
      else if (action === 'toggle') { await api(`schedules/${schedule.id}/toggle`, 'POST', { version: schedule.version }); refresh(); }
      else setModal({ type: 'history', slots: await api(`schedules/${schedule.id}/history`) });
    } catch (error) { notify(error.message); }
  }
  // A new card goes to the chosen competency; with several chosen the form asks which one.
  const boardId = selected[0] ?? 'backend';
  function click(e, task) {
    if (dragging.current || e.target.closest('button')) return;
    if (removing) { if (!task.activeRunId) setRemoving(toggleIn(removing, task.id)); } else openTask(task.id);
  }

  return <>
    {slot && createPortal(<><section className="hero-heading"><div><h1 id="board-title">{selectionTitle(selected)}</h1>
      <p className="hero-numbers">{[['Всего задач', tasks.length, 'stat-total'], ['Агенты работают', tasks.filter(t => t.activeRunId).length, 'stat-work'], ['На проверке', count('AgentReview') + count('InReview') + count('Validation'), 'stat-review'], ['Готово', count('Done'), 'stat-done']].map(([title, value, id]) => <span key={id}>{title} <strong id={id}>{value}</strong></span>)}</p></div>
      <div className="toolbar">{removing ? <><button className="glass" onClick={() => setRemoving(null)}>Отмена</button><button className="danger" disabled={!removing.length} onClick={remove}>Удалить выбранные · {removing.length}</button></>
        : <>{hidden > 0 && <button className="glass" onClick={() => { writeSection('hidden', []); refresh(); }}>Вернуть удалённые · {hidden}</button>}
          <button className="glass" disabled={!tasks.length} onClick={() => setRemoving([])}>Удалить задачи</button><button id="new-task" className="bright" disabled={!data.boards.length} onClick={() => setModal({ type: 'new', boardId })}>＋ Новая задача</button></>}</div></section>
      <CompetencyBar className="tabs" selected={selected} onToggle={id => setSelected(list => toggleIn(list, id))} label="Компетенции на доске">
        {selected.length > 0 && <button type="button" className="reset" onClick={() => setSelected([])}>Показать все</button>}</CompetencyBar></>, slot)}
    {removing && <div className="notice" role="status">Отметьте карточки, которые нужно убрать. Задачи с работающим агентом выбрать нельзя.</div>}
    <section id="kanban" className="kanban" aria-label="Доска задач">{COLUMNS.map(column => {
      const all = drag?.column === column ? drag.ids.map(id => tasks.find(t => t.id === id)).filter(Boolean) : columnTasks(tasks, column), limit = shown[column] ?? PAGE;
      return <section className="column" key={column} data-stage={column} aria-label={columnNames[column]}><h2 className="column-head">{columnNames[column]}<span className="count">{all.length}</span></h2>
        <div className="cards" data-stage={column} onDragOver={e => { if (drag?.column === column) e.preventDefault(); }} onDrop={e => drop(e, column)}>
          {all.slice(0, limit).map(t => <article key={t.id} data-task={t.id} data-stage={column} tabIndex={0} role="button" aria-label={t.title} aria-pressed={removing ? removing.includes(t.id) : undefined} draggable={!removing && column !== 'Done'}
            className={`card ${t.humanReview && column === 'InReview' ? 'human' : ''} ${t.stage === 'ToDo' && t.dependencyIds.some(id => data.options.find(o => o.id === id)?.stage !== 'Done') ? 'waiting' : ''} ${t.activeRunId ? 'running' : ''} ${drag?.task.id === t.id ? 'dragging' : drag?.column === column && drag.task.boardId !== t.boardId ? 'foreign' : ''} ${removing?.includes(t.id) ? 'picked' : ''}`}
            onClick={e => click(e, t)} onKeyDown={e => { if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) { e.preventDefault(); click(e, t); } }}
            onDragStart={e => startDrag(e, t, column)} onDragOver={e => over(e, t, column)} onDragEnd={() => { if (!moved.current) refresh(); moved.current = false; endDrag(); }}>
            <div className="card-top"><span className="card-code">{t.id.slice(0, 8).toUpperCase()}</span>{column !== 'Done' && !removing && <span className="arrows"><button aria-label="Выше" onClick={() => send(t, moveTask(data.tasks, t, -1))}>↑</button><button aria-label="Ниже" onClick={() => send(t, moveTask(data.tasks, t, 1))}>↓</button></span>}</div>
            <h3>{t.title}</h3><div className="card-bottom"><DependencyBadge task={t} options={data.options} />{column === 'InReview' && <span className="badge red">Ревью человеком</span>}{t.activeRunId && <span className="badge live">Агент работает<span className="typing" aria-hidden="true"><i /><i /><i /></span></span>}{t.paused && <span className="badge amber">Пауза</span>}{t.blocker && <span className="badge red">Требуется внимание</span>}</div>
            <div className="card-person"><CompetencyBadge id={t.boardId} />{person(t) && <span className="who"><StaffAvatar gender={person(t).gender} look={person(t).look} size={20} title={person(t).name} /><span aria-hidden="true">{person(t).name}</span></span>}</div>
          </article>)}
          {all.length > limit && <button className="secondary small" onClick={() => setShown({ ...shown, [column]: limit + PAGE })}>Показать ещё {Math.min(PAGE, all.length - limit)}</button>}
          {!all.length && <div className="empty">{EMPTY_COLUMN[column]}</div>}</div>
        {column === 'ToDo' && all.length > 1 && <div className="queue-note">Верхняя своей компетенции пойдёт в работу первой</div>}</section>;
    })}</section>
    <section className="recurring"><div className="section-heading"><div><h2><Icon name="repeat" size={20} />Повторяющиеся задачи</h2><p className="muted">Сами появляются в To Do по расписанию</p></div><button id="new-schedule" className="secondary" disabled={!data.boards.length} onClick={() => setModal({ type: 'schedule', boardId })}>＋ Создать повторение</button></div>
      <div className="table-wrap"><table><thead><tr><th>Задача</th><th>Компетенция</th><th>Периодичность</th><th>Дни</th><th>Следующий слот</th><th>Состояние</th><th><span className="sr-only">Действия</span></th></tr></thead><tbody id="schedules">{schedules.length ? schedules.map(s => <tr key={s.id}><td className="schedule-title">{s.title}</td><td><CompetencyBadge id={s.boardId} />{isMockBoard(s.boardId) && <span className="muted"> мок, не срабатывает</span>}</td><td>Каждые {Math.floor(s.intervalHours / 24)} д. {s.intervalHours % 24} ч.</td><td>{s.days.map(d => days[d]).join(', ')}</td><td>{date(s.nextAt)}<br /><span className="muted">{s.timeZone}</span></td><td><span className={`badge ${s.enabled ? 'green' : ''}`}>{s.enabled ? 'Включено' : 'Пауза'}</span></td><td className="table-actions"><button className="secondary small" onClick={() => scheduleAction('edit', s)}>Изменить</button><button className="secondary small" onClick={() => scheduleAction('toggle', s)}>{s.enabled ? 'Пауза' : 'Включить'}</button><button className="secondary small" onClick={() => scheduleAction('history', s)}>История</button></td></tr>) : <tr><td colSpan="7" className="empty">Создайте повторение — задачи будут появляться по расписанию.</td></tr>}</tbody></table></div></section>
  </>;
}
