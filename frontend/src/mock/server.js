// Stand-in for the endpoints this backend does not have: three more competencies with their cards,
// the Agent Review → Validation flow and the administration sections. State lives in localStorage of this
// browser. Nothing here talks to Gigacode, Bitbucket, chats or Git.
import { useCallback, useState } from 'react';
import { COMPETENCIES, competency, isMockBoard } from '../competencies.js';
import { renameStaff, SECTIONS, seedBoards, seedFamilies, seedTasks, STAFF_HOME, staffOf } from './data.js';

const KEY = 'giga-mock-v1';
let memory = null, mode = 'Disabled', people = [], stageOfServerTask = new Map();
function load() {
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved?.cards) { if (!saved.cards.some(c => c.task.mock)) saved.cards.push(...seedFamilies(Date.now())); renameStaff(saved.cards); return memory = saved; } } catch { /* storage is optional */ }
  return memory ??= { cards: seedTasks(Date.now()), boards: seedBoards(), schedules: [], sections: {} };
}
function save(state) { memory = state; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* kept in memory */ } }

export const readSection = name => load().sections[name] ?? SECTIONS[name]();
export function writeSection(name, value) { const state = load(); state.sections[name] = value; save(state); }
export function useSection(name) {
  const [value, setValue] = useState(() => readSection(name));
  const write = useCallback(next => {
    const result = typeof next === 'function' ? next(readSection(name)) : next;
    writeSection(name, result); setValue(result);
  }, [name]);
  return [value, write];
}

// ── Mock runner ──────────────────────────────────────────────────────────────
const STEP_MS = 40000, MAX_RUNS = 4;
let freePlaces = MAX_RUNS;
const next = list => Math.max(0, ...list.map(x => x.id)) + 1;
const log = (card, kind, author, text, at) => card.events.push({ id: next(card.events), kind, author, text, at: new Date(at).toISOString() });
const member = (boardId, not) => { const own = staffOf(boardId).filter(p => p !== not); return own[Math.floor(Math.random() * own.length)]; };
function start(card, role, stage, at) {
  const employeeId = role === 'Executor' ? card.task.executorEmployeeId ??= member(card.task.boardId) : member(card.task.boardId, card.task.executorEmployeeId);
  const run = { id: crypto.randomUUID(), role, state: 'Running', startedAt: new Date(at).toISOString(), finishedAt: null, sessionId: `mock-${card.task.id.slice(0, 8)}-${role}`, runner: 'Mock', employeeId };
  card.runs.push(run); log(card, 'started', 'system', `Запущен ${role} (Mock)`, at);
  Object.assign(card.task, { stage, activeRunId: run.id, until: at + STEP_MS, version: card.task.version + 1 });
}
function stop(card, state, at) {
  const run = card.runs.find(r => r.id === card.task.activeRunId);
  if (run) Object.assign(run, { state, finishedAt: new Date(at).toISOString() });
  Object.assign(card.task, { activeRunId: null, until: 0, version: card.task.version + 1 });
}
const bottom = (cards, boardId, stage) => Math.max(0, ...cards.filter(c => c.task.boardId === boardId && c.task.stage === stage).map(c => c.task.position)) + 1024;
function rework(cards, card, text, author, at) {
  card.task.position = bottom(cards, card.task.boardId, 'ToDo');
  Object.assign(card.task, { stage: 'ToDo', reworks: card.task.reworks + 1, version: card.task.version + 1 });
  log(card, 'rework', author, text, at);
}
// Server runs come first: mock runs that no longer fit under the common limit wait for a place.
const working = (cards, places) => cards.filter(c => c.task.activeRunId).slice(0, places);
// One tick: finished steps move their cards on, free places take the top available card of each queue.
export function advance(cards, now, isDone = () => true, places = MAX_RUNS) {
  let changed = false;
  const placed = working(cards, places);
  for (const card of cards) {
    const t = card.task;
    if (!t.activeRunId) continue;
    if (!placed.includes(card)) { t.until = now + STEP_MS; continue; }
    if (t.until > now) continue;
    changed = true; stop(card, 'Succeeded', now);
    if (t.stage === 'InWork') { log(card, 'result', 'Executor', 'МОК: результат передан на проверку', now); start(card, 'Critic', 'AgentReview', now); }
    else if (t.stage === 'AgentReview') {
      if (!t.reworks && parseInt(t.id.slice(0, 2), 16) % 4 === 0) rework(cards, card, 'МОК: критик просит приложить доказательства проверки', 'Critic', now);
      else { log(card, 'accepted', 'Critic', 'МОК: замечаний нет', now); if (t.humanReview) t.stage = 'InReview'; else start(card, 'Validator', 'Validation', now); }
    } else { log(card, 'validated', 'Validator', 'МОК: проверка пройдена', now); t.stage = 'Done'; t.resultJson = JSON.stringify({ summary: 'МОК: карточка прошла все стадии. Реальная работа и проверки не выполнялись.' }); }
  }
  // A split order is summed up when the cards it gave birth to are done.
  for (const card of cards) {
    const t = card.task;
    if (t.stage !== 'Validation' || t.activeRunId || t.paused || t.blocker || !t.dependencyIds.every(isDone) || cards.filter(x => x.task.activeRunId).length >= places) continue;
    start(card, 'Validator', 'Validation', now); changed = true;
  }
  for (const c of COMPETENCIES) {
    if (cards.filter(x => x.task.activeRunId).length >= places || cards.some(x => x.task.boardId === c.id && x.task.stage === 'InWork' && x.task.activeRunId)) continue;
    const top = cards.filter(x => x.task.boardId === c.id && x.task.stage === 'ToDo' && !x.task.paused && !x.task.blocker && x.task.dependencyIds.every(isDone)).sort((a, b) => a.task.position - b.task.position)[0];
    if (top) { start(top, 'Executor', 'InWork', now); changed = true; }
  }
  return changed;
}
function tick() {
  const state = load();
  if (mode === 'Mock') advance(state.cards, Date.now(), id => (state.cards.find(c => c.task.id === id)?.task.stage ?? stageOfServerTask.get(id)) === 'Done', freePlaces);
  save(state); return state;
}
// Runs stand still while execution is off, so the board does not claim that somebody works.
const current = () => mode === 'Mock' ? working(load().cards, freePlaces) : [];
const view = (task, placed = current()) => ({ ...task, activeRunId: placed.some(c => c.task.id === task.id) ? task.activeRunId : null });
const visible = tasks => { const hidden = new Set(readSection('hidden')); return tasks.filter(t => !hidden.has(t.id)); };
const settle = member => member && { ...member, boardId: STAFF_HOME[member.id] ?? member.boardId };

// ── Requests ─────────────────────────────────────────────────────────────────
// Returns undefined when the real server has to answer.
export async function mockApi(path, method, data, signal, server) {
  const [route, query = ''] = path.split('?'), params = new URLSearchParams(query), [root, id, action] = route.split('/');
  const real = () => server(path, method, data, signal);
  if (route === 'boards') {
    const boards = [...(await real()).map(b => ({ ...b, name: COMPETENCIES.some(c => c.id === b.id) ? competency(b.id).name : b.name })), ...Object.values(load().boards)];
    return boards.sort((a, b) => competency(a.id).order - competency(b.id).order);
  }
  if (root === 'boards' && isMockBoard(id)) {
    const state = load(), board = state.boards[id], { compareModels, defaultRepositories, ...rest } = data;
    if (board.version !== data.version) throw new Error('Настройки изменились');
    state.boards[id] = { ...board, ...rest, compareModelsJson: JSON.stringify(compareModels), defaultRepositoriesJson: JSON.stringify(defaultRepositories), version: board.version + 1 };
    save(state); return state.boards[id];
  }
  if (route === 'staff') return people = (await real()).map(settle);
  if (route === 'runtime' && method === 'GET') {
    const runtime = await real(); mode = runtime.mode;
    const agentLimit = readSection('limit') ?? runtime.agentLimit;
    freePlaces = Math.min(MAX_RUNS, Math.max(0, agentLimit - runtime.activeAgents)); // one limit for server and mock runs
    return { ...runtime, serverLimit: runtime.agentLimit, agentLimit, activeAgents: runtime.activeAgents + current().length };
  }
  if (route === 'office') {
    const office = await real(), find = id => people.find(p => p.id === id) ?? null;
    const agents = office.agents.map(a => ({ ...a, employee: settle(a.employee), executorEmployee: settle(a.executorEmployee), criticEmployee: settle(a.criticEmployee) }));
    const busy = new Set(agents.filter(a => a.state === 'Running' && a.employee).map(a => a.employee.id));
    for (const { task, runs } of current()) {
      const run = runs.find(r => r.id === task.activeRunId); if (!run || busy.has(run.employeeId)) continue;
      busy.add(run.employeeId);
      // The office knows two roles: a validator works at a desk like an executor.
      const role = run.role === 'Critic' ? 'Critic' : 'Executor';
      agents.push({ ...run, role, taskId: task.id, title: run.role === 'Validator' ? `Валидация: ${task.title}` : task.title, boardId: task.boardId, needsAttention: false, waitingForReview: false, employee: find(run.employeeId), executorEmployee: role === 'Critic' ? find(task.executorEmployeeId) : null, criticEmployee: null, outcome: null });
    }
    return { ...office, agents };
  }
  if (route === 'task-options') {
    const own = load().cards.map(({ task }) => ({ id: task.id, boardId: task.boardId, title: task.title, stage: task.stage, mock: true })), options = await real();
    stageOfServerTask = new Map(options.map(o => [o.id, o.stage]));
    return visible([...own, ...options]);
  }
  if (root === 'schedules' && id !== 'preview') return mockSchedules(id, action, method, data, params, server);
  if (root !== 'tasks') return undefined;
  if (route === 'tasks' && method === 'GET') return visible(isMockBoard(params.get('boardId')) ? tick().cards.filter(c => c.task.boardId === params.get('boardId')).map(c => view(c.task)) : [...await real(), ...tick().cards.filter(c => c.task.boardId === params.get('boardId')).map(c => view(c.task))]);
  if (route === 'tasks' && isMockBoard(data.boardId)) {
    const state = load(), now = Date.now(), title = data.title || data.prompt.split('\n')[0].slice(0, 100);
    const task = { id: crypto.randomUUID(), boardId: data.boardId, title, prompt: data.prompt, criteria: data.criteria, source: data.source, stage: 'ToDo', position: bottom(state.cards, data.boardId, 'ToDo'), dependencyIds: data.dependencyIds, attachmentIds: data.attachmentIds ?? [], humanReview: data.humanReview, paused: false, blocker: null, reworks: 0, version: 1, parentId: null, createdByRunId: null, mock: true, repositoriesJson: JSON.stringify(data.repositories ?? []), linksJson: JSON.stringify(data.links ?? []), resultJson: null, activeRunId: null, until: 0, executorEmployeeId: null, createdAt: new Date(now).toISOString() };
    const card = { task, events: [], runs: [] }; log(card, 'created', 'human', 'Задача добавлена в To Do', now);
    state.cards.push(card); save(state); return { task, created: true };
  }
  if (id === 'reorder' && isMockBoard(data.boardId)) {
    const state = load(); data.ids.forEach((taskId, i) => { const card = state.cards.find(c => c.task.id === taskId); if (card) card.task.position = (i + 1) * 1024; });
    save(state); return null;
  }
  if (id === 'reorder') {
    // Mock cards on a board of the server take places between its own cards; the server orders only those.
    const state = load(), own = new Map(state.cards.map(c => [c.task.id, c.task])), ids = []; let since = 0;
    for (const taskId of data.ids) if (own.has(taskId)) own.get(taskId).position = ids.length * 1024 + ++since; else { ids.push(taskId); since = 0; }
    save(state); return ids.length ? server(path, method, { ...data, ids }, signal) : null;
  }
  const state = load(), card = state.cards.find(c => c.task.id === id);
  if (!card) return undefined;
  const { task } = card, now = Date.now();
  if (!action) return { task: view(task), events: card.events, runs: [...card.runs].reverse(), children: state.cards.filter(c => c.task.parentId === id).map(({ task: c }) => ({ id: c.id, title: c.title, boardId: c.boardId, stage: c.stage })), attachments: task.attachmentIds.length ? await server('attachments?ids=' + encodeURIComponent(task.attachmentIds.join(',')), 'GET', undefined, signal) : [] };
  if (action === 'review') {
    if (!data.accepted && !data.comment?.trim()) throw new Error('Укажите замечания');
    if (data.accepted) { log(card, 'accepted', 'human', data.comment || 'Принято', now); start(card, 'Validator', 'Validation', now); }
    else rework(state.cards, card, data.comment, 'human', now);
  }
  if (action === 'pause') task.paused = true;
  if (action === 'resume') { Object.assign(task, { paused: false, blocker: null }); if (task.stage === 'Validation' && !task.activeRunId) start(card, 'Validator', 'Validation', now); }
  if (action === 'cancel') { stop(card, 'Cancelled', now); Object.assign(task, { paused: true, blocker: 'Запуск отменён пользователем.' }); log(card, 'error', 'system', 'Запуск отменён пользователем', now); }
  if (action === 'messages') log(card, 'message', `human → ${data.target}`, data.text, now);
  if (action === 'dependencies') { task.dependencyIds = data.dependencyIds; log(card, 'dependencies', 'human', 'Зависимости обновлены', now); }
  if (action === 'attachments') { task.attachmentIds = data.attachmentIds; log(card, 'attachments', 'human', 'Обновлены вложения', now); }
  if (action === 'reset-sessions') log(card, 'session-reset', 'human', 'Сессии сброшены', now);
  task.version++; save(state); return null;
}
async function mockSchedules(id, action, method, data, params, server) {
  let state = load(); const own = state.schedules.find(s => s.id === id);
  if (method === 'GET' && !id) return isMockBoard(params.get('boardId')) ? state.schedules.filter(s => s.boardId === params.get('boardId')) : undefined;
  if (own && action === 'history') return [];
  if (own && action === 'toggle') { own.enabled = !own.enabled; own.version++; save(state); return null; }
  if (!own && !(method === 'POST' && !id && isMockBoard(data.boardId))) return undefined;
  const [nextAt] = await server('schedules/preview', 'POST', data);
  const { daysInterval, hoursInterval, links, repositories, ...rest } = data;
  const schedule = { ...own, ...rest, id: own?.id ?? crypto.randomUUID(), title: data.title || data.prompt.split('\n')[0].slice(0, 100), intervalHours: daysInterval * 24 + hoursInterval, linksJson: JSON.stringify(links ?? []), repositoriesJson: JSON.stringify(repositories ?? []), nextAt, enabled: own?.enabled ?? true, version: (own?.version ?? 0) + 1 };
  state = load(); state.schedules = [...state.schedules.filter(s => s.id !== schedule.id), schedule]; save(state); return schedule;
}
