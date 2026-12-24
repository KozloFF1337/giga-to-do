export const SEATS_PER_FLOOR = 20;
export const roles = { Executor: 'Исполнитель', Critic: 'Критик', ExecutorReply: 'Ответ критику' };
export const roleShort = { Executor: 'исп.', Critic: 'критик', ExecutorReply: 'ответ' };
// Canvas label: staff name (role is shown by label color and in the roster), or role · task for unnamed runs.
export const agentLabel = agent => agent.employee ? agent.employee.name : `${roles[agent.role]} · ${agent.taskId.slice(0, 4)}`;
export function agentStatus(agent) {
  if (agent.state === 'Running') return { label: 'Работает', tone: 'green', active: true };
  if (agent.state !== 'Succeeded' || agent.needsAttention) return { label: 'Требуется внимание', tone: 'red', active: false };
  if (agent.waitingForReview) return { label: 'Ждёт ревью человека', tone: 'amber', active: false };
  return { label: 'Запуск завершён', tone: '', active: false };
}
// Keep seats stable across snapshots, including out-of-order server lists.
// Completed runs linger only for the server's 45-second recent window.
export function allocateSeats(previous, agents) {
  const ids = new Set(agents.map(a => a.id));
  const result = new Map([...previous].filter(([id]) => ids.has(id)));
  const used = new Set(result.values());
  for (const agent of agents) {
    if (result.has(agent.id)) continue;
    let slot = 0; while (used.has(slot)) slot++;
    result.set(agent.id, slot); used.add(slot);
  }
  return result;
}

// ── Meeting rooms ────────────────────────────────────────────────────────────
// Executor runs sit at desks on work floors (SEATS_PER_FLOOR each). Critic runs and
// executor replies are a discussion: critic and the task's executor meet in a room on
// a meeting floor (ROOMS_PER_FLOOR each). Both kinds of floors are added when full.
export const ROOMS_PER_FLOOR = 6;
export const meetingPhases = {
  review: { label: 'Идёт ревью', tone: 'green' }, question: { label: 'Критик задал вопрос', tone: 'amber' },
  reply: { label: 'Исполнитель отвечает', tone: 'green' }, answered: { label: 'Ответ дан, ждёт критика', tone: 'amber' },
  accepted: { label: 'Принято', tone: 'green' }, rework: { label: 'Возврат на доработку', tone: 'red' },
  attention: { label: 'Требуется внимание', tone: 'red' }
};
export const finalPhase = phase => phase === 'accepted' || phase === 'rework' || phase === 'attention';
function phaseOf(run) {
  if (run.state === 'Running') return run.role === 'Critic' ? 'review' : 'reply';
  if (run.state !== 'Succeeded') return 'attention';
  if (run.role === 'Critic') return run.outcome === 'accepted' ? 'accepted' : run.outcome === 'rework' ? 'rework' : run.outcome === 'question' ? 'question' : 'attention';
  return run.outcome === 'completed' || run.outcome === 'question' ? 'answered' : 'attention';
}
const time = v => (v ? Date.parse(v) : 0);
// One meeting per task with a critic/reply run in the snapshot; the latest run decides the phase.
export function buildMeetings(agents) {
  const byTask = new Map();
  for (const a of agents) if (a.role !== 'Executor') (byTask.get(a.taskId) ?? byTask.set(a.taskId, []).get(a.taskId)).push(a);
  return [...byTask].map(([taskId, runs]) => {
    const latest = runs.find(r => r.state === 'Running') ?? [...runs].sort((a, b) => time(b.finishedAt ?? b.startedAt) - time(a.finishedAt ?? a.startedAt))[0];
    return {
      id: taskId, taskId, title: latest.title, boardId: latest.boardId, runId: latest.id, runner: latest.runner,
      phase: phaseOf(latest), active: latest.state === 'Running', speaker: latest.role === 'Critic' ? 'critic' : 'executor',
      critic: (latest.role === 'Critic' ? latest.employee : latest.criticEmployee) ?? null,
      executor: (latest.role === 'ExecutorReply' ? latest.employee : latest.executorEmployee) ?? null,
      at: time(latest.state === 'Running' ? latest.startedAt : latest.finishedAt)
    };
  }).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}
// Who is physically where. A person appears in one place only: their running run wins,
// then the most recent meeting; elsewhere they are shown as a name plate on the chair.
// A finished desk run of someone who went to a meeting leaves the work floor.
export function placePeople(agents, meetings) {
  const running = new Map(agents.filter(a => a.state === 'Running' && a.employee).map(a => [a.employee.id, a]));
  const placed = new Set(running.keys());
  const seats = meetings.map(m => {
    const seat = (person, role) => {
      if (!person) return { person: null, present: false };
      const run = running.get(person.id);
      if (run) return { person, present: run.taskId === m.taskId && run.role !== 'Executor', busyWith: run.taskId === m.taskId ? null : run };
      if (placed.has(person.id)) return { person, present: false, busyWith: null };
      placed.add(person.id); return { person, present: true, busyWith: null };
    };
    return { ...m, criticSeat: seat(m.critic, 'critic'), executorSeat: seat(m.executor, 'executor') };
  });
  const inMeeting = new Set(seats.flatMap(m => [m.criticSeat, m.executorSeat]).filter(s => s.present).map(s => s.person.id));
  const desks = agents.filter(a => a.role === 'Executor' && (a.state === 'Running' || !a.employee || !inMeeting.has(a.employee.id)));
  return { desks, meetings: seats };
}
// Floors: work floors first, then meeting floors; at least one of each.
export function buildFloors(desks, deskSlots, meetings, roomSlots) {
  const work = Math.max(1, ...desks.map(a => Math.floor(deskSlots.get(a.id) / SEATS_PER_FLOOR) + 1));
  const meet = Math.max(1, ...meetings.map(m => Math.floor(roomSlots.get(m.id) / ROOMS_PER_FLOOR) + 1));
  const floors = [];
  for (let i = 0; i < work; i++) {
    const here = desks.filter(a => Math.floor(deskSlots.get(a.id) / SEATS_PER_FLOOR) === i);
    floors.push({ key: `work:${i}`, kind: 'work', index: i, label: `Этаж ${i + 1}`, people: here.length,
      busy: here.filter(a => a.state === 'Running').length, attention: here.filter(a => agentStatus(a).tone === 'red').length });
  }
  for (let i = 0; i < meet; i++) {
    const here = meetings.filter(m => Math.floor(roomSlots.get(m.id) / ROOMS_PER_FLOOR) === i);
    floors.push({ key: `meet:${i}`, kind: 'meet', index: i, label: meet > 1 ? `Переговорки ${i + 1}` : 'Переговорки', people: here.length,
      rooms: ROOMS_PER_FLOOR, busy: here.filter(m => m.active).length, attention: here.filter(m => m.phase === 'attention').length });
  }
  return floors;
}
// Every scene is 34×26 tiles plus a wing: extra columns on both sides. The picture fills the whole
// width of its block; when that would make it taller than the screen, the wings get wider instead.
export const SCENE_COLS = 34, SCENE_ROWS = 26;
const HEAD_ROOM = 190, MIN_HEIGHT = 620, MAX_WING = 14; // px of the page around the picture; tiles
export const sceneCols = wing => SCENE_COLS + 2 * wing;
export function sceneWing(width, viewportHeight) {
  const tallest = Math.max(MIN_HEIGHT, viewportHeight - HEAD_ROOM);
  return Math.min(MAX_WING, Math.max(0, Math.ceil((width * SCENE_ROWS / tallest - SCENE_COLS) / 2)));
}
// Room geometry on a meeting floor: 3×2 rooms of 10×10 tiles (wider with a wing, the table stays in
// the middle), corridor at rows 12–13.
export function roomGeometry(k, wing = 0) {
  const side = 10 + Math.floor(2 * wing / 3), middle = 30 + 2 * wing - 2 * side, n = k % 3;
  const col = [1, 2 + side, 3 + side + middle][n], width = n === 1 ? middle : side, inner = col + Math.floor((width - 10) / 2);
  const top = k < 3, row = top ? 1 : 15;
  return {
    col, row, top, width,
    doorRow: top ? 11 : 14, doorCols: [inner + 4, inner + 5],
    corridor: [inner + 4 + (k % 2), top ? 12 : 13],
    table: [inner + 3, row + 4],
    executorSeat: [inner + 4, row + 4], criticSeat: [inner + 4, row + 8]
  };
}

// Beach: staff members without work relax until a task arrives. Each resting person takes the
// next free spot; spot order mixes activities so even a few people make a lively beach.
export const SEA_ROWS = 7;
export const beachActivities = {
  volley: 'Играет в волейбол', swim: 'Плавает с трубкой', surf: 'Серфит', lounge: 'Загорает',
  bar: 'Сидит в баре', castle: 'Строит замок из песка', walk: 'Занимается своим хобби'
};
// People who used to just stroll each have a hobby; the index is the one within 'walk'.
const HOBBIES = ['frisbee', 'console', 'yoga', 'treasure', 'console', 'yoga'];
const hobbyLabels = { frisbee: 'Играет во фрисби с собакой', console: 'Играет в приставку', yoga: 'Занимается йогой', treasure: 'Ищет клад' };
export const hobbyOf = index => HOBBIES[index % HOBBIES.length];
const SPOT_ORDER = ['volley', 'volley', 'swim', 'lounge', 'bar', 'volley', 'volley', 'castle', 'walk', 'surf',
  'swim', 'lounge', 'bar', 'castle', 'walk', 'swim', 'lounge', 'bar', 'lounge', 'swim',
  'walk', 'lounge', 'lounge', 'swim', 'lounge', 'lounge', 'walk', 'walk', 'swim', 'walk'];
export const BEACH_SPOTS = SPOT_ORDER.length;
// Spot i → activity and its index within that activity (0-based).
export function beachSpot(i) {
  const activity = SPOT_ORDER[i];
  return { activity, index: SPOT_ORDER.slice(0, i).filter(a => a === activity).length };
}
// Every third swimmer lies on an inflatable mattress, the others snorkel.
export const onMattress = index => index % 3 === 1;
// Loungers 2–5 are the two middle pairs: people there sit and play cards, the rest sunbathe.
export const playsCards = index => index >= 2 && index <= 5;
export function beachLabel(i) {
  const { activity, index } = beachSpot(i);
  if (activity === 'swim' && onMattress(index)) return 'Дрейфует на матрасе';
  if (activity === 'lounge' && playsCards(index)) return 'Играет в карты';
  if (activity === 'walk') return hobbyLabels[hobbyOf(index)];
  return beachActivities[activity];
}
// Games for two: volleyball opponents, card partners and console players. Such a pair of spots is
// either full or empty, nobody plays them alone.
const spotOf = (activity, index) => SPOT_ORDER.findIndex((a, i) => a === activity && beachSpot(i).index === index);
export const BEACH_PAIRS = [['volley', 0, 1], ['volley', 2, 3], ['lounge', 2, 3], ['lounge', 4, 5], ['walk', 1, 4]]
  .map(([activity, a, b]) => [spotOf(activity, a), spotOf(activity, b)]);
const PARTNER = new Map(BEACH_PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));
// previous: Map id → spot; ids: everyone resting now. People keep their spots; when a partner leaves
// for a task, the one left joins another lonely player or takes up something to do alone.
export function allocateBeach(previous, ids) {
  const present = new Set(ids), result = new Map([...previous].filter(([id]) => present.has(id)));
  const at = new Map([...result].map(([id, spot]) => [spot, id]));
  const put = (id, spot) => { if (at.get(result.get(id)) === id) at.delete(result.get(id)); result.set(id, spot); at.set(spot, id); };
  const lonely = () => BEACH_PAIRS.flat().filter(spot => at.has(spot) && !at.has(PARTNER.get(spot)));
  const freeSolo = () => SPOT_ORDER.findIndex((_, spot) => !PARTNER.has(spot) && !at.has(spot));
  const waiting = ids.filter(id => !result.has(id));
  for (const spot of lonely()) if (waiting.length) put(waiting.shift(), PARTNER.get(spot)); // newcomers join those who wait
  for (let left = lonely(); left.length > 1; left = lonely()) put(at.get(left[1]), PARTNER.get(left[0]));
  for (let spot = 0; spot < BEACH_SPOTS && waiting.length; spot++) {
    if (at.has(spot)) continue;
    if (!PARTNER.has(spot)) put(waiting.shift(), spot);
    else if (waiting.length > 1) { put(waiting.shift(), spot); put(waiting.shift(), PARTNER.get(spot)); }
  }
  // One person is still without a partner, or a newcomer is left with only game spots free.
  const [single] = lonely(), id = single === undefined ? waiting.shift() : at.get(single);
  if (id !== undefined) {
    const solo = freeSolo(), pair = single ?? BEACH_PAIRS.flat().find(spot => !at.has(spot));
    if (solo >= 0) put(id, solo);
    else if (pair !== undefined) { // everything for one is taken: invite somebody who is busy alone
      const guest = [...at].reverse().find(([spot]) => !PARTNER.has(spot))[1];
      put(id, pair); put(guest, PARTNER.get(pair));
    }
  }
  return result;
}
// From time to time people get bored and do something else. since: Map id → when the person started
// the current activity (ms). Returns the new Map id → spot, or null when nobody is due yet.
// Whoever has been busy longest goes first: swaps with somebody else, takes a free spot, or leaves
// for / from a game together with a partner, so the pairs above stay complete.
export const BORED_MS = 75000, SETTLED_MS = 30000;
export function rotateBeach(spots, since, now, random = Math.random) {
  const stayed = id => now - (since.get(id) ?? now), at = new Map([...spots].map(([id, spot]) => [spot, id]));
  const person = [...spots.keys()].filter(id => stayed(id) >= BORED_MS).sort((a, b) => stayed(b) - stayed(a))[0];
  if (person === undefined) return null;
  const from = spots.get(person), result = new Map(spots), activity = beachLabel(from);
  const shuffled = list => list.map(v => [random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const settled = id => stayed(id) >= SETTLED_MS;
  const freeSolo = not => shuffled(SPOT_ORDER.map((_, spot) => spot)).find(spot => spot !== not && !PARTNER.has(spot) && !at.has(spot) && beachLabel(spot) !== activity);
  for (const to of shuffled(SPOT_ORDER.map((_, spot) => spot).filter(spot => beachLabel(spot) !== activity))) {
    const other = at.get(to);
    if (other !== undefined) {
      if (!settled(other)) continue;
      result.set(person, to); result.set(other, from); return result; // swap
    }
    const mate = at.get(PARTNER.get(from)), seat = PARTNER.get(to);
    if (seat === undefined && mate === undefined) { result.set(person, to); return result; }
    if (seat === undefined) { // the game is over: both go and do something alone
      const spot = freeSolo(to); if (spot === undefined) continue;
      result.set(person, to); result.set(mate, spot); return result;
    }
    // An empty game needs two: the same partner or somebody who is busy alone.
    const friend = mate ?? shuffled([...spots.keys()]).find(id => id !== person && !PARTNER.has(spots.get(id)) && settled(id));
    if (friend === undefined) continue;
    result.set(person, to); result.set(friend, seat); return result;
  }
  return null;
}
// Sand castle: grows for 45 s with two builders (90 s with one), stands finished for 10 s, then a
// crumbling phase of 3 s and everything starts over. Nobody builds → it stays as it is.
const CASTLE_BUILD = 45, CASTLE_SHOW = 10, CASTLE_FALL = 3;
export function advanceCastle(seconds, dt, builders) {
  if (!builders) return seconds;
  return (seconds + (seconds < CASTLE_BUILD ? dt * Math.min(2, builders) / 2 : dt)) % (CASTLE_BUILD + CASTLE_SHOW + CASTLE_FALL);
}
export function castleState(seconds) {
  if (seconds < CASTLE_BUILD) return { phase: 'build', grown: seconds / CASTLE_BUILD };
  if (seconds < CASTLE_BUILD + CASTLE_SHOW) return { phase: 'done', grown: 1 };
  return { phase: 'fall', grown: Math.max(0, 1 - (seconds - CASTLE_BUILD - CASTLE_SHOW) / CASTLE_FALL) };
}
// Who rests: everyone in the pool who is not running a task, not at a desk (finished runs stay ~45 s)
// and not sitting in a meeting that is still going on.
export function restingStaff(staff, agents, meetings, now, verdictMs) {
  const away = new Set(agents.filter(a => a.employee && (a.state === 'Running' || a.role === 'Executor')).map(a => a.employee.id));
  for (const m of meetings) {
    if (finalPhase(m.phase) && now - m.at > verdictMs) continue;
    for (const seat of [m.criticSeat, m.executorSeat]) if (seat.person && seat.present) away.add(seat.person.id);
  }
  return staff.filter(m => !away.has(m.id));
}
