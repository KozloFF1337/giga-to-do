// Competencies in the order of the interface. `server: false` means this backend has no such board yet:
// its cards, settings and runs come from mock/server.js.
export const COMPETENCIES = [
  { id: 'teamlead', name: 'Team Lead', icon: '🧭', server: false },
  { id: 'analytics', name: 'SA', icon: '📝', server: true },
  { id: 'backend', name: 'Backend', icon: '⚙️', server: true },
  { id: 'frontend', name: 'Frontend', icon: '🎨', server: true },
  { id: 'testing', name: 'QA', icon: '🔍', server: true },
  { id: 'generalist', name: 'Generalist', icon: '🧰', server: false },
  { id: 'watch', name: 'Наблюдение', icon: '◎', server: false }
];
const byId = new Map(COMPETENCIES.map((c, i) => [c.id, { ...c, order: i }]));
export const competency = id => byId.get(id) ?? { id, name: id, icon: '▫', server: true, order: COMPETENCIES.length };
export const isMockBoard = id => byId.get(id)?.server === false;
// A mock team lead also gives work to boards the server has: such cards carry their own mark.
export const isMockCard = task => !!task.mock || isMockBoard(task.boardId);

// Six columns of the board. The server has four stages: its InReview is split by who reviews the result.
export const COLUMNS = ['ToDo', 'InWork', 'AgentReview', 'InReview', 'Validation', 'Done'];
export const columnNames = { ToDo: 'To Do', InWork: 'In Work', AgentReview: 'Agent Review', InReview: 'In Review', Validation: 'Validation', Done: 'Done' };
export const columnOf = task => task.stage === 'InReview' && !task.humanReview ? 'AgentReview' : task.stage;
// Columns this card goes through. Server cards have one review (critic or human) and no validation.
export const pathOf = task => isMockCard(task)
  ? COLUMNS.filter(c => c !== 'InReview' || task.humanReview)
  : ['ToDo', 'InWork', task.humanReview ? 'InReview' : 'AgentReview', 'Done'];

// Common board: every competency keeps its own queue, cards of the selected ones are shown together.
export const pickTasks = (tasks, selected) => selected.length ? tasks.filter(t => selected.includes(t.boardId)) : tasks;
export function columnTasks(tasks, column) {
  const list = tasks.filter(t => columnOf(t) === column);
  if (column === 'Done') return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const place = new Map(), seen = {};
  for (const t of [...list].sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))) place.set(t.id, seen[t.boardId] = (seen[t.boardId] ?? 0) + 1);
  return list.sort((a, b) => place.get(a.id) - place.get(b.id) || competency(a.boardId).order - competency(b.boardId).order);
}
// New order of one competency queue. The server wants all ids of its stage, so cards of the same stage
// shown in another column (critic and human review) keep their places.
export function queueOrder(tasks, task, visibleIds) {
  const queue = tasks.filter(t => t.boardId === task.boardId && t.stage === task.stage).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt)).map(t => t.id);
  const own = visibleIds.filter(id => queue.includes(id)), moved = new Set(own);
  return queue.map(id => moved.has(id) ? own.shift() : id);
}
export function moveTask(tasks, task, delta) {
  const ids = columnTasks(tasks.filter(t => t.boardId === task.boardId), columnOf(task)).map(t => t.id), i = ids.indexOf(task.id), j = i + delta;
  if (j < 0 || j >= ids.length) return null;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return queueOrder(tasks, task, ids);
}
export const selectionTitle = selected => !selected.length || selected.length === COMPETENCIES.length ? 'Все компетенции'
  : selected.length <= 3 ? COMPETENCIES.filter(c => selected.includes(c.id)).map(c => c.name).join(' + ') : `Выбрано компетенций: ${selected.length}`;
