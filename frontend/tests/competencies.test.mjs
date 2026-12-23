import test from 'node:test';
import assert from 'node:assert/strict';
import { columnOf, columnTasks, moveTask, pathOf, pickTasks, queueOrder, selectionTitle } from '../src/competencies.js';
import { branchOf, forest, layoutTree } from '../src/progress-model.js';
import { advance, mockApi } from '../src/mock/server.js';
import { seedFamilies, seedTasks } from '../src/mock/data.js';
import { parseSkill } from '../src/admin/skills-model.js';

const task = (id, boardId, stage, position, extra = {}) => ({ id, boardId, stage, position, humanReview: false, createdAt: '2026-12-01T00:00:00Z', dependencyIds: [], ...extra });
const ids = list => list.map(t => t.id).join('');

test('several competencies share one board, no choice shows all', () => {
  const tasks = [task('a', 'backend', 'ToDo', 1), task('b', 'testing', 'ToDo', 1), task('c', 'teamlead', 'ToDo', 1)];
  assert.equal(ids(pickTasks(tasks, ['backend', 'testing'])), 'ab');
  assert.equal(ids(pickTasks(tasks, [])), 'abc');
  assert.equal(selectionTitle(['testing', 'backend']), 'Backend + QA');
  assert.equal(selectionTitle([]), 'Все компетенции');
});
test('server review is split into critic and human columns', () => {
  assert.equal(columnOf(task('a', 'backend', 'InReview', 1)), 'AgentReview');
  assert.equal(columnOf(task('a', 'backend', 'InReview', 1, { humanReview: true })), 'InReview');
  assert.deepEqual(pathOf(task('a', 'backend', 'ToDo', 1)), ['ToDo', 'InWork', 'AgentReview', 'Done']);
  assert.ok(pathOf(task('a', 'generalist', 'ToDo', 1)).includes('Validation'));
});
test('the common column keeps every own queue in order and moves inside it', () => {
  const tasks = [task('a', 'backend', 'ToDo', 5000), task('b', 'testing', 'ToDo', 1), task('c', 'backend', 'ToDo', 6000), task('d', 'testing', 'ToDo', 2)];
  assert.equal(ids(columnTasks(tasks, 'ToDo')), 'abcd');
  assert.deepEqual(moveTask(tasks, tasks[2], -1), ['c', 'a']);
  assert.equal(moveTask(tasks, tasks[0], -1), null);
});
test('reordering one review column keeps cards of the other one in place', () => {
  const tasks = [task('a', 'backend', 'InReview', 1), task('h', 'backend', 'InReview', 2, { humanReview: true }), task('b', 'backend', 'InReview', 3)];
  assert.deepEqual(queueOrder(tasks, tasks[0], ['b', 'x', 'a']), ['b', 'h', 'a']);
});
const at = m => `2026-12-01T00:0${m}:00Z`, states = b => b.main.map(s => `${s.key}:${s.state}`).join(' ');
test('progress keeps the returns in the arch above the work step', () => {
  const t = task('a', 'backend', 'InWork', 1, { activeRunId: 'r3' });
  const runs = [{ id: 'r3', role: 'Executor', state: 'Running', startedAt: at(5) }, { id: 'r2', role: 'Critic', state: 'Succeeded', startedAt: at(3) }, { id: 'r1', role: 'Executor', state: 'Succeeded', startedAt: at(1) }];
  const rework = [{ id: 1, kind: 'rework', author: 'Critic', at: at(4), text: 'мало проверок' }], b = branchOf(t, rework, runs);
  assert.equal(states(b), 'Created:done Taken:done InWork:running AgentReview:ahead Done:ahead');
  assert.deepEqual(b.loop.map(d => `${d.role}:${d.state}:${d.fix}`), ['Executor:done:false', 'Critic:failed:false', 'Executor:running:true']);
  assert.equal(b.loop[1].text, 'мало проверок'); assert.equal(b.returns, 1); assert.equal(b.passed, 2); assert.equal(b.open, false);
  const returned = branchOf(task('a', 'backend', 'ToDo', 1), rework, runs.slice(1));
  assert.equal(states(returned), 'Created:done Taken:done InWork:waiting AgentReview:ahead Done:ahead'); assert.equal(returned.open, true);
});
test('a new card waits at the second step, a finished one has passed them all', () => {
  assert.equal(states(branchOf(task('a', 'backend', 'ToDo', 1), [], [])), 'Created:done Taken:waiting InWork:ahead AgentReview:ahead Done:ahead');
  const b = branchOf(task('a', 'backend', 'Done', 1), [{ id: 1, kind: 'accepted', author: 'Critic', at: at(4), text: '' }], [{ role: 'Critic', state: 'Succeeded', startedAt: at(3) }]);
  assert.equal(b.passed, b.main.length); assert.deepEqual(b.loop, []);
});
test('a person who checks after the critic gets an own dot', () => {
  const b = branchOf(task('a', 'backend', 'Done', 1, { humanReview: true }), [{ id: 1, kind: 'accepted', author: 'Critic', at: at(4), text: '' }, { id: 2, kind: 'accepted', author: 'human', at: at(5), text: 'Принято' }], [{ id: 'c', role: 'Critic', state: 'Succeeded', startedAt: at(3) }]);
  assert.deepEqual(b.loop.map(d => d.role), ['Critic', 'human']);
});
test('cards created by a card grow from the step that created them', () => {
  const root = task('a', 'teamlead', 'Validation', 1, { dependencyIds: ['b'] });
  const tasks = [root, task('b', 'backend', 'Done', 1, { parentId: 'a', createdByRunId: 'e' }), task('c', 'watch', 'ToDo', 1, { parentId: 'a', createdByRunId: 'k' }), task('d', 'frontend', 'ToDo', 1, { parentId: 'b' }), task('e', 'frontend', 'ToDo', 1, { parentId: 'gone' })];
  const runs = [{ id: 'e', role: 'Executor', state: 'Succeeded', startedAt: at(1) }, { id: 'k', role: 'Critic', state: 'Succeeded', startedAt: at(3) }];
  const trees = forest(tasks); assert.deepEqual(trees.map(t => t.members.length), [4, 1]);
  const { rows, links, waits, width } = layoutTree(trees[0], t => branchOf(t, [], t.id === 'a' ? runs : []));
  assert.equal(ids(rows.map(r => r.task)), 'acbd'); // the later step first: vertical lines do not cross
  const step = key => rows[0].nodes.find(n => n.key === key).x;
  assert.deepEqual(links.slice(0, 2).map(l => l.x), [step('AgentReview'), step('InWork')]);
  assert.ok(links.every(l => l.x2 > l.x) && rows.every(r => r.nodes.at(-1).x < width));
  assert.equal(waits.length, 1); assert.equal(waits[0].x2, step('Validation')); assert.ok(waits[0].side < rows[0].nodes[0].x);
});
test('waiting lines never share a lane, an entry or an exit', () => {
  const cards = seedFamilies(Date.now()), byId = new Map(cards.map(c => [c.task.id, c]));
  const { waits, rows, left } = layoutTree(forest(cards.map(c => c.task))[0], t => branchOf(t, byId.get(t.id).events, byId.get(t.id).runs));
  assert.equal(waits.length, 8);
  const cross = (a, b) => Math.min(a.from.y, a.to.y) <= Math.max(b.from.y, b.to.y) && Math.min(b.from.y, b.to.y) <= Math.max(a.from.y, a.to.y);
  for (const a of waits) for (const b of waits) if (a !== b) {
    assert.ok(a.side !== b.side || !cross(a, b));
    if (a.to === b.to) { assert.notEqual(a.over, b.over); assert.notEqual(a.enter, b.enter); }
    if (a.from === b.from) assert.notEqual(a.under, b.under);
  }
  assert.ok(waits.every(w => w.side + left >= 5));
  rows.slice(1).forEach((r, i) => assert.equal(r.top, rows[i].top + rows[i].height));
});
test('demo families: every parent and dependency exists and the order is summed up last', () => {
  const now = Date.now(), cards = seedFamilies(now), byId = new Map(cards.map(c => [c.task.id, c]));
  for (const { task: t } of cards) {
    if (t.parentId) assert.ok(byId.get(t.parentId).runs.some(r => r.id === t.createdByRunId), t.title);
    assert.ok(t.dependencyIds.every(id => byId.has(id)));
  }
  const isDone = id => byId.get(id).task.stage === 'Done', lead = cards[0].task;
  advance(cards, now, isDone); assert.equal(lead.activeRunId, null);
  for (let i = 1; i < 60; i++) advance(cards, now + i * 60000, isDone);
  assert.ok(cards.every(c => c.task.stage === 'Done'));
});
test('mock cards walk to human review or Done and never skip a blocked or paused card', () => {
  const now = Date.now(), cards = seedTasks(now);
  for (let i = 1; i < 60; i++) advance(cards, now + i * 60000);
  for (const { task: t } of cards) assert.ok(t.stage === 'Done' || t.stage === 'InReview' && t.humanReview || t.paused || t.blocker, `${t.title}: ${t.stage}`);
  assert.ok(cards.some(c => c.task.blocker && c.task.stage === 'Validation'));
  assert.ok(cards.some(c => c.task.paused && c.task.stage === 'ToDo'));
});
test('a verdict and the run it starts at the same moment keep their order', () => {
  const at = '2026-12-01T00:04:00Z', t = task('a', 'generalist', 'Validation', 1, { activeRunId: 'v' });
  const b = branchOf(t, [{ id: 1, kind: 'accepted', author: 'Critic', at, text: '' }], [{ id: 'v', role: 'Validator', state: 'Running', startedAt: at }, { id: 'c', role: 'Critic', state: 'Succeeded', startedAt: '2026-12-01T00:03:00Z' }]);
  assert.equal(states(b), 'Created:done Taken:done InWork:done AgentReview:done Validation:running Done:ahead');
  assert.deepEqual(b.loop.map(d => `${d.role}:${d.state}`), ['Critic:done', 'Validator:running']);
});
test('mock runs above the common limit wait instead of moving on', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const cards = ['a', 'b'].map(id => ({ task: task(id, 'generalist', 'InWork', 1, { activeRunId: 'r' + id, until: now - 1, reworks: 1 }), events: [], runs: [{ id: 'r' + id, role: 'Executor', state: 'Running', startedAt: '2026-11-30T23:59:00Z' }] }));
  advance(cards, now, () => true, 1);
  assert.deepEqual(cards.map(c => c.task.stage), ['AgentReview', 'InWork']);
});
test('a queue with server and mock cards: the server gets only its own cards', async () => {
  const mock = (await mockApi('tasks?boardId=backend', 'GET', undefined, undefined, async () => []))[0], sent = [];
  const send = async (path, method, data) => { sent.push([path, data.ids]); };
  await mockApi('tasks/reorder', 'POST', { boardId: 'backend', stage: 'ToDo', ids: ['s1', mock.id, 's2'] }, undefined, send);
  assert.deepEqual(sent, [['tasks/reorder', ['s1', 's2']]]);
  const { task: t } = await mockApi('tasks/' + mock.id, 'GET');
  assert.ok(t.position > 1024 && t.position < 2048);
});
test('SKILL.md needs a name, a description and steps', () => {
  assert.equal(parseSkill('---\nname: my-skill\ndescription: Когда\n---\nШаги').skill.id, 'my-skill');
  for (const bad of ['', 'текст', '---\nname: Плохое имя\ndescription: x\n---\nШаги', '---\nname: a\ndescription: b\n---\n']) assert.equal(parseSkill(bad).skill, undefined);
});
