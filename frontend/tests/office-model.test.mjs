import assert from 'node:assert/strict';
import test from 'node:test';
import { agentStatus, allocateSeats, roomGeometry, SCENE_ROWS, sceneCols, sceneWing, SEATS_PER_FLOOR } from '../src/office-model.js';

test('the scene fills the width of its block and is never taller than the screen allows', () => {
  for (const [width, screen] of [[350, 844], [763, 747], [1000, 900], [1062, 900], [1396, 1000], [1440, 1300], [1440, 700]]) {
    const wing = sceneWing(width, screen), height = width * SCENE_ROWS / sceneCols(wing);
    assert.ok(Number.isInteger(wing) && wing >= 0); assert.ok(height <= Math.max(620, screen - 190), `${width}×${screen}: ${height}`);
  }
  assert.equal(sceneWing(763, 747), 0); assert.equal(sceneWing(1396, 1000), 6);
});
test('three rooms side by side take the whole width with any wing, the table stands inside', () => {
  for (let wing = 0; wing <= 14; wing++) for (const row of [0, 3]) {
    const rooms = [0, 1, 2].map(n => roomGeometry(row + n, wing));
    assert.equal(rooms[0].col, 1); assert.equal(rooms[2].col + rooms[2].width, sceneCols(wing) - 1);
    for (const n of [0, 1]) assert.equal(rooms[n].col + rooms[n].width + 1, rooms[n + 1].col); // one wall between
    for (const r of rooms) assert.ok(r.width >= 10 && r.table[0] > r.col && r.table[0] + 3 < r.col + r.width);
  }
});

test('100 active agents get unique seats on five floors; recent agents also fit', () => {
  const agents = Array.from({ length: 120 }, (_, i) => ({ id: String(i) }));
  const seats = allocateSeats(new Map(), agents);
  assert.equal(new Set(seats.values()).size, 120);
  assert.equal(Math.floor(seats.get('99') / SEATS_PER_FLOOR), 4);
  assert.equal(Math.floor(seats.get('119') / SEATS_PER_FLOOR), 5);
});
test('snapshots keep seats stable when order changes or a run finishes', () => {
  const first = allocateSeats(new Map(), [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  const next = allocateSeats(first, [{ id: 'c' }, { id: 'b', state: 'Succeeded' }, { id: 'd' }]);
  assert.equal(next.get('b'), first.get('b'));
  assert.equal(next.get('c'), first.get('c'));
  assert.equal(next.get('d'), first.get('a'));
  assert.equal(next.has('a'), false);
});
test('only running processes animate work; review, error and completion are distinct', () => {
  assert.equal(agentStatus({ state: 'Running', runner: 'Mock' }).active, true);
  assert.equal(agentStatus({ state: 'Succeeded', waitingForReview: true }).label, 'Ждёт ревью человека');
  for (const state of ['Failed', 'Interrupted', 'Cancelled']) {
    const status = agentStatus({ state }); assert.equal(status.active, false); assert.equal(status.tone, 'red');
  }
  assert.equal(agentStatus({ state: 'Succeeded' }).active, false);
  assert.equal(agentStatus({ state: 'Succeeded', needsAttention: true }).tone, 'red');
});

import { buildFloors, buildMeetings, placePeople, ROOMS_PER_FLOOR } from '../src/office-model.js';
const anna = { id: 'anna', name: 'Анна', gender: 'F', look: 0 }, boris = { id: 'boris', name: 'Борис', gender: 'M', look: 1 }, ivan = { id: 'ivan', name: 'Иван', gender: 'M', look: 2 };
const run = (id, taskId, role, state, extra = {}) => ({ id, taskId, role, state, title: 't', boardId: 'b', startedAt: '2026-12-12T10:00:00Z', finishedAt: state === 'Running' ? null : '2026-12-12T10:01:00Z', ...extra });

test('critic run becomes a meeting with the task executor; the executor leaves the desk floor', () => {
  const agents = [run('e1', 'T', 'Executor', 'Succeeded', { employee: anna }), run('c1', 'T', 'Critic', 'Running', { employee: boris, executorEmployee: anna })];
  const meetings = buildMeetings(agents);
  assert.equal(meetings.length, 1); assert.equal(meetings[0].phase, 'review');
  const placed = placePeople(agents, meetings);
  assert.equal(placed.desks.length, 0);
  assert.equal(placed.meetings[0].executorSeat.present, true);
  assert.equal(placed.meetings[0].criticSeat.present, true);
});
test('a busy executor is a name plate, never in two places', () => {
  const agents = [run('e2', 'U', 'Executor', 'Running', { employee: anna }), run('c1', 'T', 'Critic', 'Running', { employee: boris, executorEmployee: anna })];
  const { desks, meetings } = placePeople(agents, buildMeetings(agents));
  assert.equal(desks.length, 1);
  assert.equal(meetings[0].executorSeat.present, false);
  assert.equal(meetings[0].executorSeat.busyWith.taskId, 'U');
});
test('phases follow outcomes: question, reply, rework, accepted', () => {
  assert.equal(buildMeetings([run('c', 'T', 'Critic', 'Succeeded', { outcome: 'question' })])[0].phase, 'question');
  assert.equal(buildMeetings([run('c', 'T', 'Critic', 'Succeeded', { outcome: 'question' }), run('r', 'T', 'ExecutorReply', 'Running', { startedAt: '2026-12-12T10:02:00Z', employee: anna, criticEmployee: boris })])[0].phase, 'reply');
  assert.equal(buildMeetings([run('c', 'T', 'Critic', 'Succeeded', { outcome: 'rework' })])[0].phase, 'rework');
  assert.equal(buildMeetings([run('c', 'T', 'Critic', 'Succeeded', { outcome: 'accepted' })])[0].phase, 'accepted');
  assert.equal(buildMeetings([run('c', 'T', 'Critic', 'Failed')])[0].phase, 'attention');
});
test('a full meeting floor builds another one; work floors grow separately', () => {
  const meetings = Array.from({ length: ROOMS_PER_FLOOR + 1 }, (_, i) => ({ id: 'm' + i, active: true, phase: 'review' }));
  const rooms = allocateSeats(new Map(), meetings);
  const desks = Array.from({ length: SEATS_PER_FLOOR + 1 }, (_, i) => ({ id: 'd' + i, state: 'Running' }));
  const floors = buildFloors(desks, allocateSeats(new Map(), desks), meetings, rooms);
  assert.deepEqual(floors.map(f => f.key), ['work:0', 'work:1', 'meet:0', 'meet:1']);
  assert.equal(floors[2].people, ROOMS_PER_FLOOR); assert.equal(floors[3].people, 1);
  assert.deepEqual(buildFloors([], new Map(), [], new Map()).map(f => f.key), ['work:0', 'meet:0']);
});

import { restingStaff, beachSpot, beachActivities, beachLabel, BEACH_SPOTS, advanceCastle, castleState, allocateBeach, BEACH_PAIRS, rotateBeach, BORED_MS } from '../src/office-model.js';
test('free staff rest on the beach; workers and meeting participants do not', () => {
  const p = (id, name) => ({ id, name, gender: 'M', look: 0, boardId: 'backend' });
  const staff = [p('a', 'Анна'), p('b', 'Борис'), p('c', 'Вера'), p('d', 'Гена'), p('e', 'Дима')];
  const agents = [
    { id: 'r1', taskId: 't1', role: 'Executor', state: 'Running', employee: staff[0] },
    { id: 'r2', taskId: 't2', role: 'Executor', state: 'Succeeded', employee: staff[1] }, // walking out of the office
    { id: 'r3', taskId: 't3', role: 'Critic', state: 'Succeeded', employee: staff[4] }
  ];
  const seat = (person, present) => ({ person, present });
  const meetings = [
    { phase: 'review', at: 0, criticSeat: seat(staff[2], true), executorSeat: seat(staff[0], false) },
    { phase: 'accepted', at: 0, criticSeat: seat(staff[4], true), executorSeat: seat(null, false) }
  ];
  const resting = restingStaff(staff, agents, meetings, 10_000, 4000).map(m => m.name);
  assert.deepEqual(resting, ['Гена', 'Дима']); // Дима's meeting ended more than 4 s ago
  assert.deepEqual(restingStaff(staff, agents, meetings, 1000, 4000).map(m => m.name), ['Гена']);
});
test('beach spots mix activities and cover the whole pool', () => {
  assert.ok(BEACH_SPOTS >= 29);
  const first = Array.from({ length: 6 }, (_, i) => beachSpot(i).activity);
  assert.ok(new Set(first).size >= 4); // a few people already do different things
  const counts = {};
  for (let i = 0; i < BEACH_SPOTS; i++) {
    const { activity, index } = beachSpot(i);
    assert.ok(activity in beachActivities);
    assert.equal(index, counts[activity] ?? 0); counts[activity] = index + 1;
  }
  assert.equal(counts.volley, 4); assert.equal(counts.surf, 1);
});
test('swimmers snorkel, every third one is on a mattress', () => {
  const labels = Array.from({ length: BEACH_SPOTS }, (_, i) => i).filter(i => beachSpot(i).activity === 'swim').map(beachLabel);
  assert.deepEqual(labels.slice(0, 3), ['Плавает с трубкой', 'Дрейфует на матрасе', 'Плавает с трубкой']);
});
test('sand castle grows with builders, stands, falls and starts over', () => {
  assert.equal(advanceCastle(10, 1, 0), 10);
  assert.equal(advanceCastle(10, 1, 1), 10.5);
  assert.equal(advanceCastle(10, 1, 2), 11);
  assert.equal(castleState(0).grown, 0);
  assert.ok(castleState(30).grown > castleState(10).grown);
  const phases = []; let at = 0;
  for (let i = 0; i < 60; i++) { const { phase } = castleState(at); if (phases.at(-1) !== phase) phases.push(phase); at = advanceCastle(at, 1, 2); }
  assert.deepEqual(phases, ['build', 'done', 'fall', 'build']);
});
test('two pairs on the loungers play cards, the rest sunbathe', () => {
  const labels = Array.from({ length: BEACH_SPOTS }, (_, i) => i).filter(i => beachSpot(i).activity === 'lounge').map(beachLabel);
  assert.equal(labels.filter(l => l === 'Играет в карты').length, 4);
  assert.equal(labels.filter(l => l === 'Загорает').length, 4);
});
test('nobody just strolls: 29 people give a treasure hunter, a frisbee player, yoga and two console players', () => {
  const labels = Array.from({ length: 29 }, (_, i) => i).filter(i => beachSpot(i).activity === 'walk').map(beachLabel).sort();
  assert.deepEqual(labels, ['Занимается йогой', 'Играет в приставку', 'Играет в приставку', 'Играет во фрисби с собакой', 'Ищет клад']);
});
test('volleyball, cards and the console are never played alone', () => {
  const check = (map, ids) => {
    const spots = [...map.values()], used = new Set(spots);
    assert.equal(map.size, ids.length); assert.equal(used.size, ids.length); // everyone has an own spot
    assert.ok(spots.every(s => s >= 0 && s < BEACH_SPOTS));
    for (const [a, b] of BEACH_PAIRS) assert.equal(used.has(a), used.has(b), `pair ${a}-${b} with ${ids.length} people`);
  };
  const staff = Array.from({ length: BEACH_SPOTS }, (_, i) => 'p' + i);
  for (let n = 0; n <= BEACH_SPOTS; n++) check(allocateBeach(new Map(), staff.slice(0, n)), staff.slice(0, n));
  // People leave and come back in random order.
  let seed = 7, map = new Map(); const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let step = 0; step < 3000; step++) { const share = random(), ids = staff.filter(() => random() < share); map = allocateBeach(map, ids); check(map, ids); }
});
test('a player left without a partner changes activity, the others stay where they are', () => {
  const ids = Array.from({ length: 12 }, (_, i) => 'p' + i), before = allocateBeach(new Map(), ids), gone = 'p0'; // a volleyball player
  const after = allocateBeach(before, ids.filter(id => id !== gone));
  const moved = ids.filter(id => id !== gone && after.get(id) !== before.get(id));
  assert.equal(moved.length, 1);
  assert.equal(beachSpot(before.get(moved[0])).activity, 'volley');
  assert.notEqual(beachSpot(after.get(moved[0])).activity, 'volley');
});
test('people change their activity after a while and games stay complete', () => {
  let seed = 11; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const n of [1, 2, 3, 7, 16, 28, 29, 30]) {
    const ids = Array.from({ length: n }, (_, i) => 'p' + i);
    let map = allocateBeach(new Map(), ids), now = 1000; const since = new Map(ids.map(id => [id, now])), done = new Map(ids.map(id => [id, new Set([beachLabel(map.get(id))])]));
    assert.equal(rotateBeach(map, since, now + BORED_MS - 1, random), null); // nobody is bored yet
    for (let step = 0; step < 1500; step++) {
      now += 5000; const next = rotateBeach(map, since, now, random); if (!next) continue;
      const moved = ids.filter(id => next.get(id) !== map.get(id)); assert.ok(moved.length >= 1 && moved.length <= 2);
      assert.equal(new Set(next.values()).size, n);
      for (const [a, b] of BEACH_PAIRS) { const used = new Set(next.values()); assert.equal(used.has(a), used.has(b)); }
      for (const id of moved) { since.set(id, now); done.get(id).add(beachLabel(next.get(id))); }
      map = next;
    }
    for (const id of ids) assert.ok(done.get(id).size >= 5, `${id} of ${n} tried ${done.get(id).size} activities`);
  }
});
