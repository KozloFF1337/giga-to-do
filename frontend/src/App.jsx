import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { COMPETENCIES } from './competencies.js';
import { Icon, MockMark, Modal } from './ui.jsx';
import HeroScene from './HeroScene.jsx';
import Board from './Board.jsx';
import { ScheduleHistory, TaskForm } from './Forms.jsx';
import { TaskDetail } from './TaskDetail.jsx';
const Progress = lazy(() => import('./Progress.jsx'));
const Office = lazy(() => import('./Office.jsx'));
const Statistics = lazy(() => import('./Statistics.jsx'));
const Comparison = lazy(() => import('./Comparison.jsx'));
const Admin = lazy(() => import('./admin/Admin.jsx'));
const empty = { boards: [], tasks: [], schedules: [], options: [], office: [], runtime: { mode: 'Disabled', activeAgents: 0, agentLimit: null } };
const VIEWS = [['board', 'Доска'], ['progress', 'Прогресс'], ['office', 'Офис'], ['stats', 'Статистика'], ['compare', 'Сравнительный анализ', 'Сравнение'], ['admin', 'Администрирование']];
// Board and Progress write their own heading into the header, the rest have a fixed one.
const HEADINGS = {
  office: ['Команда в работе', 'Исполнители сидят за столами, ревью идёт в переговорках, а свободные сотрудники отдыхают на пляже.'],
  stats: ['Статистика', 'Сколько агенты сделали, где ошиблись и кто отличился.'],
  compare: ['Сравнительный анализ', 'Какая модель лучше справляется с задачами компетенции.'],
  admin: ['Администрирование', 'Как работают агенты, куда приходят уведомления и какие навыки кому выданы.']
};
function remembered(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function remember(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ } }

export default function App() {
  const [view, setView] = useState(() => { const v = remembered('giga-view', 'board'); return VIEWS.some(([id]) => id === v) ? v : 'board'; });
  const [selected, setSelected] = useState(() => { const list = remembered('giga-competencies', []); return Array.isArray(list) ? list.filter(id => COMPETENCIES.some(c => c.id === id)) : []; });
  const [data, setData] = useState(empty);
  const [connection, setConnection] = useState('Подключение…');
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [changingMode, setChangingMode] = useState(false);
  const [staff, setStaff] = useState([]);
  const [slot, setSlot] = useState(null);
  useEffect(() => remember('giga-competencies', selected), [selected]);
  useEffect(() => { api('staff').then(setStaff).catch(() => setStaff([])); }, []);
  const dragging = useRef(false);
  const notify = useCallback(text => setToast(String(text)), []);
  const refresh = useCallback(() => setRefreshTick(n => n + 1), []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 6000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    const controller = new AbortController(), get = path => api(path, 'GET', undefined, controller.signal);
    let pending = false;
    const load = async () => {
      if (pending || dragging.current) return; pending = true;
      try {
        const [boards, runtime, options, office] = await Promise.all([get('boards'), get('runtime'), get('task-options'), get('office')]);
        // All competencies are loaded at once: the board only filters them, so a choice is applied instantly.
        const [tasks, schedules] = await Promise.all(['tasks', 'schedules'].map(kind => Promise.all(boards.map(b => get(`${kind}?boardId=${encodeURIComponent(b.id)}`))).then(lists => lists.flat())));
        if (controller.signal.aborted || dragging.current) return;
        setData({ boards, tasks, schedules, runtime, options, office: office.agents }); setConnection('Подключено');
      } catch { if (!controller.signal.aborted) setConnection('Нет связи'); }
      finally { pending = false; }
    };
    load();
    const events = new EventSource('/api/events');
    events.addEventListener('refresh', load);
    events.onerror = () => { if (!controller.signal.aborted) setConnection('Переподключение…'); };
    // Polling also recovers when an intermediary buffers SSE.
    const timer = setInterval(load, 5000);
    return () => { controller.abort(); events.close(); clearInterval(timer); };
  }, [refreshTick]);
  // The comparison tab appears once comparison was enabled for any competency and stays for its history.
  const hasComparison = data.boards.some(b => b.compareSince);
  const openTask = useCallback(id => setModal({ type: 'task', id }), []);
  const close = useCallback(() => setModal(null), []);
  const switchView = value => { setView(value); remember('giga-view', value); window.scrollTo(0, 0); };
  async function modeChanged(mode) {
    if (mode !== 'Disabled' && !confirm(mode === 'Mock' ? 'Включить тестовый режим? Он автоматически принимает задачи без реальной работы.' : 'Запускать Gigacode для доступных задач? Убедитесь, что CLI, навыки и разрешения настроены.')) return;
    setChangingMode(true);
    try { await api('runtime', 'PUT', { mode }); refresh(); }
    catch (error) { notify(error.message); } finally { setChangingMode(false); }
  }
  const page = view === 'compare' && data.boards.length && !hasComparison ? 'board' : view, { mode } = data.runtime, connected = connection === 'Подключено';
  const titles = { task: 'Задача', new: 'Новая задача', schedule: modal?.schedule ? 'Изменить повторение' : 'Повторяющаяся задача', history: 'История повторений' };
  // One competency has its own landscape and colour; several stand side by side under one sky.
  const tone = page !== 'board' ? page : selected.length === 1 ? selected[0] : 'all';
  const lands = page === 'board' ? COMPETENCIES.map(c => c.id).filter(id => !selected.length || selected.includes(id)) : null;
  const busy = new Set(data.office.filter(a => a.state === 'Running' && a.employee).map(a => a.employee.id));
  const people = lands ? staff.filter(m => lands.includes(m.boardId)).map(m => ({ ...m, busy: busy.has(m.id) })) : [];
  return <div className="app" data-tone={tone}>
    <div className={`hero ${lands ? 'with-team' : ''}`}>
      <HeroScene theme={tone} lands={lands} people={people} />
      <header className="topbar"><a className="brand" href="/"><span className="brand-mark" aria-hidden="true">G</span><span className="brand-name">Giga To Do</span></a>
        <nav className="views" aria-label="Представление">{VIEWS.filter(([id]) => id !== 'compare' || hasComparison).map(([id, label, short]) => <button key={id} className={page === id ? 'active' : ''} aria-pressed={page === id} aria-label={label} onClick={() => switchView(id)}><Icon name={id} /><span className="view-label">{label}</span>{short && <span className="view-short">{short}</span>}</button>)}</nav>
        <div className="runtime"><span id="connection" className={`connection ${connected ? '' : 'offline'}`} title={connection}><i /><span>{connection}</span></span>
          <span className="agent-meter" title="Агентов работает сейчас / предел">Агенты <strong id="agent-count">{data.runtime.activeAgents} / {data.runtime.agentLimit ?? '—'}</strong></span>
          <label htmlFor="runner"><span className="sr-only">Исполнение</span><select id="runner" value={mode} disabled={changingMode || !data.boards.length} onChange={e => modeChanged(e.target.value)}><option value="Disabled">Выключено</option><option value="Mock">Тестовый режим</option><option value="Gigacode">Gigacode</option></select></label></div>
      </header>
      {HEADINGS[page] ? <section className="hero-heading"><div><h1>{HEADINGS[page][0]}</h1><p>{HEADINGS[page][1]}</p></div></section> : <div className="hero-slot" ref={setSlot} />}
    </div>
    <main>
      <div id="mode-warning" className="notice" hidden={mode === 'Gigacode'}>{mode === 'Mock' ? 'Тестовый режим: карточки проходят стадии автоматически. Реальная работа и проверки не выполняются.' : 'Исполнение выключено. Готовьте задачи и расписания — команда начнёт работу после включения.'}</div>
      {page === 'board' ? <Board slot={slot} data={data} staff={staff} selected={selected} setSelected={setSelected} openTask={openTask} setModal={setModal} refresh={refresh} notify={notify} dragging={dragging} />
        : <Suspense fallback={<div className="empty">Загрузка…</div>}>
          {page === 'progress' && <Progress slot={slot} tasks={data.tasks} staff={staff} openTask={openTask} />}
          {page === 'office' && <Office agents={data.office} boards={data.boards} staff={staff} connected={connected} openTask={openTask} />}
          {page === 'stats' && <Statistics boards={data.boards} />}
          {page === 'compare' && <Comparison boards={data.boards} />}
          {page === 'admin' && <Admin boards={data.boards} runtime={data.runtime} saved={refresh} notify={notify} />}
        </Suspense>}
      <footer><span>Giga To Do · <MockMark /> — данные, которых ещё нет в бэкенде</span><span>Прогресс и решения сохраняются в карточках</span></footer>
    </main>
    {modal && <Modal key={modal.type + (modal.id || modal.schedule?.id || '')} title={titles[modal.type]} close={close}>
      {['new', 'schedule'].includes(modal.type) && <TaskForm boardId={modal.boardId} boards={data.boards} options={data.options} recurring={modal.type === 'schedule'} schedule={modal.schedule} close={close} saved={refresh} notify={notify} />}
      {modal.type === 'task' && <TaskDetail id={modal.id} options={data.options} openTask={openTask} saved={refresh} notify={notify} />}
      {modal.type === 'history' && <ScheduleHistory slots={modal.slots} openTask={openTask} />}
    </Modal>}
    <div id="toast" role="status" hidden={!toast}>{toast}</div>
  </div>;
}
