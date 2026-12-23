import { columnNames, columnOf, pathOf } from './competencies.js';

const COLUMN_OF_ROLE = { Executor: 'InWork', Critic: 'AgentReview', Validator: 'Validation' };
export const CHECKERS = { Critic: 'критик', Validator: 'валидатор', human: 'человек' };
export const stepStates = { done: 'пройдено', running: 'идёт', waiting: 'ждёт', failed: 'возврат или сбой', ahead: 'впереди' };

// One card as a line: the main steps it has to pass and the arch of checks above the work step.
// Runs give the attempts and who checked, 'rework' events give the returns.
export function branchOf(task, events, runs) {
  const known = runs.filter(r => COLUMN_OF_ROLE[r.role]).map(r => ({ at: r.startedAt, run: r }));
  const items = [...known, ...events.filter(e => e.kind === 'rework' || e.kind === 'accepted').map(e => ({ at: e.at, event: e }))]
    .sort((a, b) => a.at.localeCompare(b.at) || !!a.run - !!b.run); // a verdict comes before the run it starts
  const loop = [];
  for (const { at, run, event } of items) {
    if (run) {
      const role = run.role, state = run.state === 'Running' ? task.activeRunId ? 'running' : 'waiting' : run.state === 'Succeeded' ? 'done' : 'failed';
      loop.push({ role, at, state, runId: run.id, check: role !== 'Executor', fix: role === 'Executor' && loop.some(d => d.returned) });
      continue;
    }
    const human = event.author === 'human', last = loop.at(-1);
    const dot = !human && last?.check && last.role !== 'human' ? last : loop[loop.push({ role: human ? 'human' : 'Critic', at, state: 'done', check: true }) - 1];
    dot.text = event.text;
    if (event.kind === 'rework') Object.assign(dot, { state: 'failed', returned: true });
  }
  const current = columnOf(task), columns = pathOf(task), place = columns.indexOf(current), started = known.length ? items.find(i => i.run).at : null;
  const state = task.blocker ? 'failed' : task.activeRunId ? 'running' : 'waiting';
  const lastOf = roles => loop.findLast(d => roles.includes(d.role))?.at;
  const workDone = events.findLast(e => e.kind === 'result')?.at ?? lastOf(['Executor']);
  const main = [
    { key: 'Created', label: 'Создана', state: 'done', at: task.createdAt },
    { key: 'Taken', label: 'Взята в работу', state: started || place > 0 ? 'done' : state, at: started },
    ...columns.slice(1).map((key, i) => {
      const at = { InWork: workDone, AgentReview: lastOf(['Critic']), InReview: lastOf(['human']), Validation: lastOf(['Validator']), Done: events.at(-1)?.at }[key];
      const step = i + 1 < place || current === 'Done' ? 'done' : i + 1 === place ? state : place === 0 && key === 'InWork' && started ? state : 'ahead';
      return { key, label: columnNames[key], state: step, at: step === 'ahead' ? null : at };
    })
  ];
  return {
    main, loop: loop.length > 1 ? loop : [], open: !!loop.at(-1)?.returned, passed: main.filter(s => s.state === 'done').length, returns: loop.filter(d => d.returned).length,
    runs: new Map(known.map(({ run }) => [run.id, COLUMN_OF_ROLE[run.role]])),
    lastAt: [task.createdAt, ...events.map(e => e.at)].reduce((a, b) => a > b ? a : b)
  };
}

// Cards that gave birth to other cards. A card whose parent is not in the list starts its own tree.
export function forest(tasks) {
  const known = new Map(tasks.map(t => [t.id, t])), children = new Map(), roots = [];
  for (const t of tasks) if (known.has(t.parentId) && t.parentId !== t.id) children.set(t.parentId, [...children.get(t.parentId) ?? [], t]); else roots.push(t);
  const members = t => [t, ...(children.get(t.id) ?? []).flatMap(members)];
  return roots.map(root => ({ root, children, members: members(root) }));
}

export const STEP = 78, ROW = 84, LINE = 57, ARCH = 30;
const GAP = 6, LANE = 7;
const DOT = 17, LETTER = 6.7;
function place(branch, x) {
  let next = x, arch = null;
  const nodes = branch.main.map(s => {
    const node = { ...s, x: next }; next += STEP;
    if (s.key === 'InWork' && branch.loop.length) {
      let at = node.x + 16, free = 0, before = null;
      const dots = branch.loop.map(d => {
        at += DOT; let label = null;
        if (d.check && d.role !== before) { label = CHECKERS[d.role]; const half = label.length * LETTER / 2; at = Math.max(at, free + half + 5); free = at + half; }
        if (d.check) before = d.role;
        return { ...d, x: at, label };
      });
      arch = { from: node.x + 16, to: at + 18, dots, open: branch.open }; next = Math.max(next, at + 18 + 30);
    }
    return node;
  });
  return { nodes, arch };
}
// Rows of one tree. Children start one step to the right of the step of the parent that created them;
// those from later steps go first, so the vertical lines never cross the lines of other cards.
export function layoutTree({ root, children }, branch) {
  const rows = [], links = [], byId = new Map();
  (function add(task, x, parent) {
    const own = branch(task), row = { task, branch: own, index: rows.length, ...place(own, x) };
    rows.push(row); byId.set(task.id, row);
    if (parent) links.push({ x: parent.x, x2: x, from: parent.row, to: row, tone: parent.row.task.boardId });
    const origin = c => {
      const key = own.runs.get(c.createdByRunId), i = row.nodes.findIndex(n => n.key === key);
      return i >= 0 ? i : Math.max(0, row.nodes.findLastIndex(n => n.at && n.at <= c.createdAt));
    };
    (children.get(task.id) ?? []).map(c => [origin(c), c]).sort((a, b) => b[0] - a[0] || a[1].createdAt.localeCompare(b[1].createdAt))
      .forEach(([i, c]) => add(c, row.nodes[i].x + STEP, { x: row.nodes[i].x, row }));
  })(root, 26, null);
  const waits = routeWaits(rows, byId);
  let height = 0;
  for (const row of rows) {
    const count = side => waits.filter(w => w[side] === row).length;
    row.top = height; row.y = height + LINE + Math.max(0, count('to') - 1) * GAP;
    row.height = row.y - height + ROW - LINE + Math.max(0, count('from') - 2) * GAP; height += row.height;
  }
  // Lanes of the root may need more room on the left than the usual margin.
  const left = Math.max(0, 6 - Math.min(6, ...waits.map(w => w.side))), right = Math.max(...rows.map(r => r.nodes.at(-1).x));
  return { rows, links, waits, left, width: left + right + 30, height };
}

// 'to' could go on only after 'from' was finished. Every such line has its own lane, its own entry and
// its own exit, ordered so that lines of one card lie inside each other and do not cross.
function routeWaits(rows, byId) {
  const waits = rows.flatMap(to => [...new Set(to.task.dependencyIds ?? [])].map(id => byId.get(id)).filter(from => from && from !== to).map(from => {
    const end = from.nodes.at(-1), ready = end.state === 'done' ? end.at : null;
    const target = to.nodes.slice(1).find(n => !n.at || n.state === 'ahead' || ready && n.at >= ready) ?? to.nodes.at(-1);
    return { from, to, x1: end.x, x2: target.x, up: from.index > to.index, base: Math.min(from.nodes[0].x, to.nodes[0].x) - 20, icon: ['InWork', 'Done'].includes(target.key), ready: !!ready };
  }));
  const lanes = new Map(), span = w => Math.abs(w.from.index - w.to.index);
  for (const w of [...waits].sort((a, b) => span(a) - span(b))) {
    const used = lanes.get(w.base) ?? lanes.set(w.base, []).get(w.base), a = Math.min(w.from.index, w.to.index), b = Math.max(w.from.index, w.to.index);
    let lane = 0; while (used[lane]?.some(([c, d]) => a <= d && c <= b)) lane++;
    (used[lane] ??= []).push([a, b]); w.side = w.base - lane * LANE;
  }
  // From the lowest entry to the highest: lines from below, inner first, then lines from above, outer first.
  const order = (a, b) => b.up - a.up || (a.up ? b.side - a.side : a.side - b.side), spread = (i, n) => (i - (n - 1) / 2) * Math.min(8, 36 / Math.max(1, n - 1));
  for (const row of rows) {
    const into = waits.filter(w => w.to === row).sort(order);
    into.forEach((w, i) => { w.over = 52 + i * GAP; const same = into.filter(v => v.x2 === w.x2); w.enter = w.x2 + spread(same.indexOf(w), same.length); });
    const out = waits.filter(w => w.from === row).sort(order);
    out.forEach((w, i) => { w.under = 16 + i * GAP; w.leave = w.x1 + spread(i, out.length); });
  }
  return waits;
}
