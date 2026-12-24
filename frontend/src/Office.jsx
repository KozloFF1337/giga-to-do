import { competency } from './competencies.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { agentLabel, agentStatus, allocateBeach, rotateBeach, BORED_MS, allocateSeats, buildFloors, buildMeetings, beachLabel, finalPhase, meetingPhases, placePeople, restingStaff, roles, roomGeometry, ROOMS_PER_FLOOR, SCENE_ROWS, sceneCols, sceneWing, SEATS_PER_FLOOR } from './office-model.js';
import { StaffAvatar } from './StaffAvatar.jsx';
import { loadPixelAssets, mountOffice, personPalette } from './pixel-engine.ts';

// Seconds a finished meeting keeps both people at the table showing the verdict before they leave.
const VERDICT_MS = 4000;

// Extra columns beside the scene, so that it fills the whole block; null until the block is measured.
function useSceneWing() {
  const stage = useRef(null), [wing, setWing] = useState(null);
  useLayoutEffect(() => {
    const measure = () => setWing(sceneWing(stage.current.clientWidth, window.innerHeight));
    const observer = new ResizeObserver(measure); observer.observe(stage.current); window.addEventListener('resize', measure); measure();
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return [stage, wing];
}

function OfficeCanvas({ kind, wing, people, plates, resting, connected, openTask, retry }) {
  const canvas = useRef(null), engine = useRef(null), latest = useRef({ people, plates, resting, connected });
  const [error, setError] = useState(''), [ready, setReady] = useState(false);
  latest.current = { people, plates, resting, connected };
  const push = () => { const l = latest.current; if (kind === 'beach') engine.current?.rest(l.resting, l.connected); else engine.current?.sync(l.people, l.connected, l.plates); };
  useEffect(() => {
    let disposed = false;
    loadPixelAssets().then(() => {
      if (disposed) return;
      engine.current = mountOffice(canvas.current, openTask, kind, wing);
      push(); setReady(true);
    }).catch(e => { if (!disposed) setError(e.message); });
    return () => { disposed = true; engine.current?.dispose(); engine.current = null; };
  }, [openTask, kind, wing]);
  useEffect(push, [people, plates, resting, connected]);
  return <div className="office-scene" style={{ aspectRatio: `${sceneCols(wing)} / ${SCENE_ROWS}` }}><canvas id="office-canvas" ref={canvas} aria-label={kind === 'beach' ? 'Pixel Agents: пляж, где отдыхают сотрудники без задач. Список отдыхающих рядом.' : kind === 'meet' ? 'Pixel Agents: переговорки критиков и исполнителей. Для клавиатуры используйте список встреч рядом.' : 'Pixel Agents: офис исполнителей. Для клавиатуры используйте список запусков рядом.'} role="img" />
    {!ready && <div className="office-loading">{error ? <><p>{error}</p><button onClick={retry}>Повторить загрузку</button></> : 'Загрузка Pixel Agents…'}</div>}</div>;
}

const busyWord = person => person.gender === 'F' ? 'занята' : 'занят';
function deskPeople(desks, slots, floor, wing) {
  return desks.filter(a => Math.floor(slots.get(a.id) / SEATS_PER_FLOOR) === floor).map(a => {
    const slot = slots.get(a.id), status = agentStatus(a);
    return { key: a.id, taskId: a.taskId, palette: personPalette(a.employee, slot), seat: `seat-${slot % 20}`, label: agentLabel(a), tone: 'executor',
      active: status.active, tool: null, attention: !status.active && (a.needsAttention || a.state !== 'Succeeded'), enter: [2 + wing + slot % 20, 22], exit: [15 + wing + slot % 5, 23] };
  });
}
const icons = {
  critic: { review: ['🔍', 'info'], question: ['?', 'info'], answered: ['⏳', 'info'], accepted: ['✓', 'good'], rework: ['↩', 'bad'] },
  executor: { reply: ['💬', 'info'], answered: ['💬', 'info'], question: ['🤔', 'info'], accepted: ['✓', 'good'], rework: ['✗', 'bad'] }
};
function meetingPeople(meetings, rooms, floor, now, wing) {
  const people = [], plates = [];
  for (const m of meetings) {
    const room = rooms.get(m.id);
    if (Math.floor(room / ROOMS_PER_FLOOR) !== floor) continue;
    const g = roomGeometry(room % ROOMS_PER_FLOOR, wing), corridor = g.corridor[1], final = finalPhase(m.phase), leave = final && now - m.at > VERDICT_MS;
    for (const role of ['critic', 'executor']) {
      const seat = role === 'critic' ? m.criticSeat : m.executorSeat, tile = role === 'critic' ? g.criticSeat : g.executorSeat;
      if (!seat.person) continue;
      if (!seat.present) {
        plates.push({ key: `${m.id}:${role}`, taskId: m.taskId, tile, text: `${seat.person.name} · ${seat.busyWith ? busyWord(seat.person) : 'на другой встрече'}` });
        continue;
      }
      const [icon, iconTone] = icons[role][m.phase] ?? [null, 'info'];
      people.push({ key: `${m.id}:${role}`, taskId: m.taskId, palette: personPalette(seat.person, room), seat: `room-${room % ROOMS_PER_FLOOR}-${role}`,
        label: seat.person.name, tone: role, active: !leave, tool: role === 'critic' ? 'Review' : null,
        attention: m.phase === 'attention' && m.speaker === role, icon, iconTone,
        enter: [g.doorCols[role === 'critic' ? 0 : 1], corridor], exit: leave ? [g.doorCols[role === 'critic' ? 0 : 1], corridor] : null });
    }
  }
  return { people, plates };
}

export default function Office({ agents, boards, staff, connected, openTask }) {
  const [stage, wing] = useSceneWing();
  const [floorKey, setFloorKey] = useState('work:0'), [retry, setRetry] = useState(0), [now, setNow] = useState(Date.now());
  const deskAllocation = useRef(new Map()), roomAllocation = useRef(new Map()), beachAllocation = useRef(new Map());
  const busySince = useRef(new Map()), [beachShift, setBeachShift] = useState(0);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const layout = useMemo(() => {
    const { desks, meetings } = placePeople(agents, buildMeetings(agents));
    deskAllocation.current = allocateSeats(deskAllocation.current, desks);
    roomAllocation.current = allocateSeats(roomAllocation.current, meetings);
    return { desks, meetings, deskSlots: deskAllocation.current, roomSlots: roomAllocation.current,
      floors: buildFloors(desks, deskAllocation.current, meetings, roomAllocation.current) };
  }, [agents]);
  // Beach: everyone from the pool without work has something to do there (see allocateBeach).
  const resting = restingStaff(staff, agents, layout.meetings, now, VERDICT_MS);
  const restingKey = resting.map(m => m.id).join(',');
  const beach = useMemo(() => {
    const before = beachAllocation.current, first = !before.size, after = allocateBeach(before, resting.map(m => m.id));
    beachAllocation.current = after;
    // On the first look everybody is somewhere in the middle of the activity, so they do not change it all at once.
    busySince.current = new Map([...after].map(([id, spot]) => [id, before.get(id) === spot && busySince.current.get(id) || Date.now() - (first ? Math.random() * BORED_MS : 0)]));
    return resting.map(m => ({ member: m, spot: beachAllocation.current.get(m.id) })).filter(r => r.spot !== undefined)
      .map(r => ({ key: r.member.id, palette: personPalette(r.member, 0), label: r.member.name, spot: r.spot, member: r.member, activity: beachLabel(r.spot) }));
  }, [restingKey, staff, beachShift]); // eslint-disable-line react-hooks/exhaustive-deps
  // One change every few seconds at most: somebody who got bored does something else.
  useEffect(() => {
    const t = setInterval(() => {
      const next = rotateBeach(beachAllocation.current, busySince.current, Date.now()); if (!next) return;
      for (const [id, spot] of next) if (beachAllocation.current.get(id) !== spot) busySince.current.set(id, Date.now());
      beachAllocation.current = next; setBeachShift(n => n + 1);
    }, 5000);
    return () => clearInterval(t);
  }, []);
  const floors = staff.length ? [...layout.floors, { key: 'beach', kind: 'beach', index: 0, label: 'Пляж', people: beach.length, busy: 0, attention: 0 }] : layout.floors;
  const floor = floors.find(f => f.key === floorKey) ?? floors[0];
  const scene = useMemo(() => floor.kind === 'beach' ? { people: [], plates: [] } : floor.kind === 'meet' ? meetingPeople(layout.meetings, layout.roomSlots, floor.index, now, wing)
    : { people: deskPeople(layout.desks, layout.deskSlots, floor.index, wing), plates: [] }, [layout, wing, floor.kind, floor.index, floor.kind === 'meet' ? now : 0]);
  const busy = new Map(agents.filter(a => a.state === 'Running' && a.employee).map(a => [a.employee.id, a]));
  const visibleDesks = layout.desks.filter(a => floor.kind === 'work' && Math.floor(layout.deskSlots.get(a.id) / SEATS_PER_FLOOR) === floor.index);
  const visibleMeetings = layout.meetings.filter(m => floor.kind === 'meet' && Math.floor(layout.roomSlots.get(m.id) / ROOMS_PER_FLOOR) === floor.index);
  const boardName = id => boards.find(b => b.id === id)?.name;
  return <section className="office-page">
    <div className="department-strip">{boards.map(b => <div key={b.id} data-tone={b.id}><span className="emoji" aria-hidden="true">{competency(b.id).icon}</span><span>{b.name}<small>в работе</small></span><strong>{agents.filter(a => a.boardId === b.id && a.state === 'Running').length}</strong></div>)}</div>
    {!connected && <div className="notice error" role="alert">Связь потеряна. Показано последнее полученное состояние; анимация приостановлена.</div>}
    <div className="office-layout"><section className="office-stage" ref={stage}><div className="office-stage-head"><span><span className="live-dot" /> {connected ? 'Состояние запусков' : 'Последний снимок'}</span>
      <div className="floor-picker" aria-label="Этажи">{floors.map(f => {
        const label = f.kind === 'beach' ? `${f.people} отдыхают` : f.kind === 'meet' ? `${f.people} из ${f.rooms} переговорок занято` : `${f.people} на этаже, ${f.busy} работают`;
        return <button key={f.key} className={`${f.key === floor.key ? 'active' : ''} ${f.kind}`} aria-pressed={f.key === floor.key} onClick={() => setFloorKey(f.key)} title={label} aria-label={`${f.label}: ${label}`}>
          {f.kind !== 'work' && <span className="floor-icon" aria-hidden="true">{f.kind === 'meet' ? '💬' : '🏖️'}</span>}{f.label}{f.people > 0 && <span className={`floor-count ${f.attention ? 'alert' : f.busy ? 'live' : f.kind === 'beach' ? 'rest' : ''}`}>{f.people}</span>}</button>;
      })}</div></div>
      {wing !== null && <OfficeCanvas key={`${floor.key}:${retry}:${wing}`} kind={floor.kind} wing={wing} people={scene.people} plates={scene.plates} resting={beach} connected={connected} openTask={openTask} retry={() => setRetry(n => n + 1)} />}
      <div className="office-caption"><span>{floor.kind === 'beach' ? 'Свободные сотрудники развлекаются на пляже, пока для них не появится задача' : floor.kind === 'meet' ? 'Критик (фиолетовая подпись) и исполнитель обсуждают задачу · нажмите, чтобы открыть' : 'Нажмите на персонажа, чтобы открыть задачу'}</span><a href="/pixel-agents/LICENSE.txt" target="_blank" rel="noreferrer">Pixel Agents · MIT ↗</a></div>
    </section>
      <aside className="office-roster">
        {floor.kind === 'beach' ? <>
          <div className="section-heading"><div><h2>Отдыхают <span className="count">{beach.length} / {staff.length}</span></h2></div></div>
          <div className="roster-list">{beach.map(r => <div className="agent-row resting" key={r.key}><span className="agent-avatar sprite"><StaffAvatar gender={r.member.gender} look={r.member.look} size={22} title={r.member.name} /></span>
            <span className="agent-info"><strong>{r.member.name}</strong><small>{boardName(r.member.boardId)}</small><span className="agent-task">{r.activity}</span><span className="badge">Ждёт задачу</span></span></div>)}
            {!beach.length && <div className="office-empty"><span>🏖️</span><h3>Пляж пуст</h3><p>Все сотрудники заняты. Освободившиеся придут сюда поиграть в волейбол, искупаться или посидеть в баре.</p></div>}</div>
        </> : floor.kind === 'work' ? <>
          <div className="section-heading"><div><h2>Запуски <span className="count">{visibleDesks.length}</span></h2></div></div>
          <div className="roster-list">{visibleDesks.map(agent => { const status = agentStatus(agent); return <button className="agent-row" key={agent.id} onClick={() => openTask(agent.taskId)}>{agent.employee ? <span className="agent-avatar sprite"><StaffAvatar gender={agent.employee.gender} look={agent.employee.look} size={22} title={agent.employee.name} /></span> : <span className="agent-avatar">И</span>}<span className="agent-info"><strong>{agent.employee ? `${agent.employee.name} · ${roles[agent.role]}` : roles[agent.role]}</strong><small>{boardName(agent.boardId)} · {agent.taskId.slice(0, 8)}</small><span className="agent-task">{agent.title}</span><span className={`badge ${status.tone}`}>{status.label}{agent.runner === 'Mock' ? ' · Mock' : ''}</span></span><span className="agent-open">↗</span></button>; })}
            {!visibleDesks.length && <div className="office-empty"><span>☕</span><h3>Пока тихо</h3><p>Когда сервис запустит задачу, исполнитель займёт компьютер на этом этаже.</p></div>}</div>
        </> : <>
          <div className="section-heading"><div><h2>Встречи <span className="count">{visibleMeetings.length} / {ROOMS_PER_FLOOR}</span></h2></div></div>
          <div className="roster-list">{visibleMeetings.map(m => { const phase = meetingPhases[m.phase]; const room = layout.roomSlots.get(m.id) % ROOMS_PER_FLOOR + 1;
            return <button className="agent-row" key={m.id} onClick={() => openTask(m.taskId)}>
              <span className="meeting-faces">{[m.criticSeat, m.executorSeat].map((s, i) => s.person ? <StaffAvatar key={i} gender={s.person.gender} look={s.person.look} size={18} title={s.person.name} /> : <span key={i} className="agent-avatar">{i ? 'И' : 'К'}</span>)}</span>
              <span className="agent-info"><strong>{m.critic?.name ?? 'Критик'} ↔ {m.executor?.name ?? 'исполнитель'}</strong><small>Переговорка {room} · {boardName(m.boardId)} · {m.taskId.slice(0, 8)}</small><span className="agent-task">{m.title}</span>
                <span className={`badge ${phase.tone}`}>{phase.label}{m.runner === 'Mock' ? ' · Mock' : ''}</span>
                {[m.criticSeat, m.executorSeat].filter(s => s.person && !s.present).map(s => <small key={s.person.id}>{s.person.name} {s.busyWith ? `${busyWord(s.person)} другой задачей` : 'на другой встрече'}</small>)}</span><span className="agent-open">↗</span></button>; })}
            {!visibleMeetings.length && <div className="office-empty"><span>💬</span><h3>Переговорки свободны</h3><p>Когда критик начнёт ревью, он и исполнитель задачи придут сюда обсудить результат.</p></div>}</div>
        </>}
        {staff.length > 0 && <section className="staff-pool" aria-label="Команда"><div className="section-heading"><div><h2>Команда <span className="count">{busy.size} / {staff.length}</span></h2></div></div>
          {boards.map(b => { const members = staff.filter(m => m.boardId === b.id); return members.length > 0 && <div className="staff-group" key={b.id}><small>{b.name}</small><div className="staff-faces">{members.map(m => { const run = busy.get(m.id); return <button key={m.id} className={`staff-face ${run ? 'busy' : ''}`} title={`${m.name} — ${run ? `${roles[run.role]}, ${boardName(run.boardId)}: ${run.title}` : (m.gender === 'F' ? 'свободна' : 'свободен')}`} onClick={() => run && openTask(run.taskId)} disabled={!run}><StaffAvatar gender={m.gender} look={m.look} size={20} title={m.name} /><span>{m.name}</span></button>; })}</div></div>; })}
          <p className="roster-note">Если профильные сотрудники заняты, задачу берёт свободный коллега с другой доски. Один сотрудник ведёт только один запуск.</p></section>}
        <p className="roster-note">Завершённые запуски видны ещё 45 секунд. Этажи достраиваются автоматически: {SEATS_PER_FLOOR} рабочих мест или {ROOMS_PER_FLOOR} переговорок на этаж.</p>
      </aside></div>
  </section>;
}
