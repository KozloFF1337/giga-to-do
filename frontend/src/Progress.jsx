import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, date } from './api.js';
import { competency, pickTasks } from './competencies.js';
import { ARCH, branchOf, CHECKERS, forest, layoutTree, stepStates } from './progress-model.js';
import { StaffAvatar } from './StaffAvatar.jsx';
import { CompetencyBar, toggleIn } from './ui.jsx';

const DAY = 86400000, PAGE = 50, ICONS = { Created: '📌', InWork: '🔨', Done: '✅' };
const plural = new Intl.PluralRules('ru');
const returnsText = n => `${n} ${{ one: 'возврат', few: 'возврата' }[plural.select(n)] ?? 'возвратов'}`;

// From the finished card down, along its own lane on the left and into the step that waited for it.
const key = w => `${w.from.task.id}>${w.to.task.id}`;
function waitPath(w) {
  const out = w.from.y + w.under, top = w.to.y - w.over, r = Math.min(5, Math.abs(top - out) / 2), end = w.to.y - (w.icon ? 33 : 11), turn = top > out ? r : -r;
  return { d: `M${w.leave} ${w.from.y + 8}V${out - r}Q${w.leave} ${out} ${w.leave - r} ${out}H${w.side + r}Q${w.side} ${out} ${w.side} ${out + turn}V${top - turn}Q${w.side} ${top} ${w.side + r} ${top}H${w.enter - r}Q${w.enter} ${top} ${w.enter} ${top + r}V${end - 5}`, arrow: `M${w.enter - 3.6} ${end - 6}H${w.enter + 3.6}L${w.enter} ${end}Z` };
}

// All lines of one tree. The rows on the left repeat the same heights, so a card and its line stay level.
function Lines({ layout, dim, openTask, tip, focus, setFocus }) {
  const { rows, links, waits, left, width, height } = layout, corner = 14;
  const about = (title, state, at, text) => ({ onPointerEnter: e => tip({ box: e.currentTarget.getBoundingClientRect(), title, state, at, text }), onPointerLeave: () => tip(null) });
  const lit = w => !!focus && (focus === key(w) || focus === w.from.task.id || focus === w.to.task.id), dimmed = focus && waits.some(lit);
  return <div className="track"><svg width={width} height={height} viewBox={`${-left} 0 ${width} ${height}`} aria-hidden="true">
    {links.map((l, i) => <path key={i} className="spawn" data-tone={l.tone} d={`M${l.x} ${l.from.y}V${l.to.y - corner}Q${l.x} ${l.to.y} ${l.x + corner} ${l.to.y}H${l.x2}`} />)}
    {[...waits].sort((a, b) => lit(a) - lit(b)).map(w => { const path = waitPath(w);
      return <g key={key(w)} data-tone={w.from.task.boardId} className={`wait ${lit(w) ? 'lit' : dimmed ? 'off' : ''}`}
        onPointerEnter={e => { setFocus(key(w)); tip({ box: new DOMRect(e.clientX, e.clientY, 0, 6), title: `«${w.to.task.title}»`, state: w.ready ? 'ждала, пока закончится' : 'ждёт, пока закончится', text: `«${w.from.task.title}»` }); }} onPointerLeave={() => { setFocus(null); tip(null); }}>
        <path className="casing" d={path.d} /><path className="way" d={path.d} /><path className="arrow" d={path.arrow} /></g>; })}
    {rows.map(({ task, nodes, arch, y }) => <g key={task.id} className={dim(task) ? 'dim' : ''}>
      {nodes.slice(1).map((n, i) => <path key={n.key} className={`line ${n.state === 'ahead' ? 'ahead' : ''}`} d={`M${nodes[i].x} ${y}H${n.x}`} />)}
      {arch && <><path className={`arch ${arch.open ? 'open' : ''}`} d={`M${arch.from} ${y}V${y - ARCH + 12}Q${arch.from} ${y - ARCH} ${arch.from + 12} ${y - ARCH}H${arch.open ? arch.dots.at(-1).x : `${arch.to - 12}Q${arch.to} ${y - ARCH} ${arch.to} ${y - ARCH + 12}V${y}`}`} />
        {arch.open && <path className="arch back" d={`M${arch.dots.at(-1).x} ${y - ARCH + 7}Q${arch.dots.at(-1).x - 6} ${y - 11} ${arch.from + 6} ${y - 9}`} />}
        {arch.dots.map((d, i) => <g key={i} {...about(d.check ? `Проверяет ${CHECKERS[d.role]}` : d.fix ? 'Доработка' : 'Работа исполнителя', d.returned ? 'возврат на доработку' : d.state === 'failed' ? 'сбой' : d.check && d.state === 'done' ? 'принято' : stepStates[d.state], d.at, d.text)}>
          {d.label && <text className="who" x={d.x} y={y - ARCH - 10}>{d.label}</text>}<circle className="hit" cx={d.x} cy={y - ARCH} r="8.5" /><circle className={`dot ${d.state} ${d.fix ? 'fix' : ''}`} cx={d.x} cy={y - ARCH} r={d.check ? 5.5 : 3.8} /></g>)}</>}
      {nodes.map(n => <g key={n.key} className="stop" transform={`translate(${n.x} ${y})`} onClick={() => openTask(task.id)} {...about(n.label, stepStates[n.state === 'failed' ? 'failed' : n.state], n.at, n.state === 'failed' ? task.blocker : null)}>
        <circle className="hit" r="15" />{n.state === 'running' && <circle className="halo" r="13" />}<circle className={`node ${n.state}`} r="7" />
        {ICONS[n.key] && (n.key === 'Created' || n.state !== 'ahead') && <text className="icon" y="-15">{ICONS[n.key]}</text>}</g>)}
    </g>)}
  </svg></div>;
}

// One tree: cards on the left, their lines on the right. Pointing at a line or a card shows who waited for whom.
function Tree({ tree, layout, tasks, staff, own, lastAt, openTask, setTip }) {
  const [focus, setFocus] = useState(null), ends = new Set(focus?.includes('>') ? focus.split('>') : []);
  return <article className="tree" data-tone={tree.root.boardId}>
      <ul className="tree-cards" aria-label={tree.root.title}>{layout.rows.map(({ task: t, branch, height }) => { const who = staff.find(m => m.id === t.executorEmployeeId), parent = tasks.find(p => p.id === t.parentId);
        return <li key={t.id} data-tone={t.boardId} className={`${own.has(t.id) ? '' : 'dim'} ${ends.has(t.id) ? 'linked' : ''}`} style={{ height }} onPointerEnter={() => setFocus(t.id)} onPointerLeave={() => setFocus(null)}>
          <span className={`tree-face ${t.activeRunId ? 'busy' : ''}`}>{who ? <StaffAvatar gender={who.gender} look={who.look} size={30} title={who.name} /> : <span className="emoji" aria-hidden="true">{competency(t.boardId).icon}</span>}</span>
          <div><button className="tree-title" title={t.title} onClick={() => openTask(t.id)}>{t.title}</button>
            <small><b>{competency(t.boardId).name}</b> · пройдено {branch.passed} из {branch.main.length}{branch.returns > 0 && <span className="bad"> · {returnsText(branch.returns)}</span>}{parent && <span className="sr-only"> · создана карточкой «{parent.title}»</span>}</small>
            <small>{t.blocker ? <span className="bad">требуется внимание</span> : t.paused ? 'пауза' : t.stage === 'Done' ? 'готово' : t.activeRunId ? 'в работе' : 'ждёт'} · {date(lastAt(t))}</small></div></li>; })}</ul>
      <Lines layout={layout} dim={t => !own.has(t.id)} openTask={openTask} tip={setTip} focus={focus} setFocus={setFocus} />
    </article>;
}

export default function Progress({ slot, tasks, staff, openTask }) {
  const [selected, setSelected] = useState([]), [unfinished, setUnfinished] = useState(false), [shown, setShown] = useState(0), [details, setDetails] = useState(new Map());
  const pending = useRef(new Set()), [tip, setTip] = useState(null);
  const now = Date.now();
  const own = useMemo(() => new Set(pickTasks(tasks, selected).filter(t => !unfinished || t.stage !== 'Done').map(t => t.id)), [tasks, selected, unfinished]);
  // A tree is shown whole as soon as one of its cards fits the filters: the rest of it only turns pale.
  const trees = useMemo(() => forest(tasks), [tasks]).filter(tree => tree.members.some(t => own.has(t.id)));
  // The task list has no time of the last change. It is read from the card history: for open cards and
  // cards created in the last three days, the rest are taken as older than a day.
  const lastAt = t => details.get(t.id)?.branch.lastAt ?? t.createdAt;
  const fresh = t => t.stage !== 'Done' || now - Date.parse(t.createdAt) < 3 * DAY;
  const sorted = trees.map(tree => ({ ...tree, at: tree.members.map(lastAt).reduce((a, b) => a > b ? a : b) })).sort((a, b) => b.at.localeCompare(a.at));
  const isRecent = tree => tree.members.some(t => t.activeRunId) || now - Date.parse(tree.at) < DAY;
  const recent = sorted.filter(isRecent), older = sorted.filter(tree => !isRecent(tree)), archive = older.slice(0, shown);
  const needed = [...new Set([...tasks.filter(fresh), ...[...recent, ...archive].flatMap(tree => tree.members)])].filter(t => details.get(t.id)?.version !== t.version && !pending.current.has(t.id)).slice(0, 12);
  const neededKey = needed.map(t => t.id + t.version).join();
  useEffect(() => {
    if (!needed.length) return;
    needed.forEach(t => pending.current.add(t.id));
    Promise.all(needed.map(t => api('tasks/' + t.id).then(d => [t.id, { version: d.task.version, branch: branchOf(d.task, d.events, d.runs) }]).catch(() => null)))
      .then(found => { needed.forEach(t => pending.current.delete(t.id)); setDetails(old => new Map([...old, ...found.filter(Boolean)])); });
  }, [neededKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = tree => {
    const layout = layoutTree(tree, t => details.get(t.id)?.branch ?? branchOf(t, [], []));
    return <Tree key={tree.root.id} {...{ tree, layout, tasks, staff, own, lastAt, openTask, setTip }} />;
  };
  const cards = tasks.filter(t => own.has(t.id));
  return <section className="progress-page">
    {slot && createPortal(<section className="hero-heading"><div><h1>Прогресс</h1><p className="hero-numbers"><span>За сутки <strong>{recent.reduce((n, tree) => n + tree.members.length, 0)}</strong></span><span>Сейчас в работе <strong>{cards.filter(t => t.activeRunId).length}</strong></span><span>Всего карточек <strong>{cards.length}</strong></span></p></div></section>, slot)}
    <div className="progress-filters"><CompetencyBar className="chips" selected={selected} onToggle={id => { setSelected(list => toggleIn(list, id)); setShown(0); }} label="Компетенции"><button type="button" className={`only ${unfinished ? 'active' : ''}`} aria-pressed={unfinished} onClick={() => setUnfinished(!unfinished)}>Только незавершённые</button></CompetencyBar>
      <ul className="legend" aria-label="Обозначения">{Object.entries(stepStates).map(([state, label]) => <li key={state}><i className={state} />{label}</li>)}<li><i className="fix" />доработка</li><li><i className="spawned" />породила задачу</li><li><i className="after" />ждала другую задачу</li></ul></div>
    {recent.length ? <div className="trees">{recent.map(show)}</div> : <div className="empty progress-empty">За последние сутки никто не двигался. Ниже — прежние ветки, или снимите фильтры.</div>}
    <section className="panel archive"><div className="panel-head"><div><h2>Раньше <span className="count">{archive.length} из {older.length}</span></h2><p className="muted">Ветки, которые молчат дольше суток.</p></div></div>
      {archive.length > 0 && <div className="trees">{archive.map(show)}</div>}
      {older.length > archive.length && <button className="secondary more" onClick={() => setShown(shown + PAGE)}>Показать ещё {Math.min(PAGE, older.length - archive.length)}</button>}</section>
    {tip && <div className="track-tip" role="tooltip" style={{ left: Math.min(Math.max(tip.box.x + tip.box.width / 2, 130), innerWidth - 130), top: tip.box.bottom + 8 }}><strong>{tip.title}</strong><span>{tip.state}{tip.at ? ` · ${date(tip.at)}` : ''}</span>{tip.text && <p>{tip.text}</p>}</div>}
  </section>;
}
