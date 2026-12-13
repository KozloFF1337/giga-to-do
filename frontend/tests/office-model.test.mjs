import assert from 'node:assert/strict';
import test from 'node:test';
import { agentStatus, allocateSeats, SEATS_PER_FLOOR } from '../src/office-model.js';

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
