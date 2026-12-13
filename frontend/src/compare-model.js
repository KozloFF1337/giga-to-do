// Model comparison helpers shared by board settings and the comparison tab.
// Same smooth weighted round-robin as ModelComparison.Cycle on the backend.
export function modelCycle(models) {
  const list = models.filter(m => m.model && m.weight > 0);
  const total = list.reduce((sum, m) => sum + m.weight, 0);
  const current = list.map(() => 0), cycle = [];
  for (let step = 0; step < total; step++) {
    let best = 0;
    list.forEach((m, i) => { current[i] += m.weight; if (current[i] > current[best]) best = i; });
    current[best] -= total;
    cycle.push(list[best].model);
  }
  return cycle;
}

// Categorical colors in fixed order (validated for colour-blind separation); a model keeps
// its slot by its position in the board configuration, never by rank.
export const MODEL_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
export function modelColors(names) {
  return Object.fromEntries(names.map((name, i) => [name, MODEL_COLORS[i % MODEL_COLORS.length]]));
}

// Metric rows of the comparison table: [key, label, format, better: 'high' | 'low' | null].
export const COMPARE_METRICS = [
  ['tasks', 'Задач взято', 'n', null],
  ['taskShare', 'Доля задач', 'pct', null],
  ['firstTryPercent', 'Принято с первого раза', 'pct', 'high'],
  ['reviewed', 'Задач с вердиктом', 'n', null],
  ['accepted', 'Принято всего', 'n', null],
  ['errors', 'Ошибки (возвраты)', 'n', null],
  ['errorsPerTask', 'Возвратов на задачу', 'dec', 'low'],
  ['questions', 'Вопросы критика', 'n', null],
  ['failures', 'Сбои всего', 'n', null],
  ['agentFailures', 'Сбои агента', 'n', null],
  ['infraFailures', 'Сбои инфраструктуры', 'n', null],
  ['failurePercent', '% сбоев от запусков', 'pct', 'low'],
  ['averageDoneSeconds', 'Среднее время до Done', 'dur', 'low'],
  ['averageExecutorSeconds', 'Работа исполнителя на задачу', 'dur', 'low'],
  ['runs', 'Запуски (исп. + крит.)', 'n', null],
  ['tokensPerTask', 'Токены на задачу', 'n', null],
  ['tokens', 'Токены всего', 'n', null],
  ['pullRequests', 'PR', 'n', null],
  ['prComments', 'Комментарии PR', 'n', null],
  ['prTasks', 'Задачи PR', 'n', null]
];

// Index of the best model for a metric, or -1 when there is no meaningful leader.
export function bestIndex(models, key, better) {
  if (!better) return -1;
  const values = models.map(m => m[key]).filter(v => v != null);
  if (values.length < 2 || new Set(values).size === 1) return -1;
  const target = better === 'high' ? Math.max(...values) : Math.min(...values);
  const hits = models.filter(m => m[key] === target);
  return hits.length === 1 ? models.indexOf(hits[0]) : -1;
}
