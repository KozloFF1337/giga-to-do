// Invented demo data for the parts of the interface this backend does not have yet.
// The people come from the staff pool; the cards, chats, repositories and tickets are all made up.
import { COMPETENCIES } from '../competencies.js';

// The pool on the server knows four boards; the three mock competencies borrow people from it.
export const STAFF_HOME = { oleg: 'teamlead', 'dmitriy-n': 'teamlead', ekaterina: 'teamlead', kirill: 'generalist', 'sergey-ch': 'generalist', kamil: 'generalist', ruslan: 'watch', eduard: 'watch', ivan: 'watch' };

// Mock cards on boards of the server are done by people who stay at home there.
const AT_HOME = { analytics: ['aleksandr', 'ilya-p', 'pavel-b', 'pavel-n'], backend: ['aleksey-k', 'aleksey-yu', 'andrey', 'mihail', 'sergey-t'], frontend: ['mariya', 'aleksey-s', 'dmitriy-k', 'egor', 'ilya-k'], testing: ['adelina', 'daniil', 'konstantin', 'roman', 'rustem'] };
export const staffOf = boardId => AT_HOME[boardId] ?? Object.keys(STAFF_HOME).filter(p => STAFF_HOME[p] === boardId);
// The first pool had invented names; saved cards move to the people who took those places. Vladimir was the last invented one.
const TOOK_PLACE = { anna: 'ekaterina', elena: 'adelina', aleksey: 'aleksey-k', dmitriy: 'dmitriy-k', ilya: 'ilya-k', pavel: 'pavel-b', sergey: 'sergey-t', artem: 'aleksandr', boris: 'aleksey-s', denis: 'aleksey-yu', fedor: 'daniil', gleb: 'dmitriy-n', grigoriy: 'ilya-p', leonid: 'kamil', maksim: 'pavel-n', nikita: 'ruslan', stepan: 'rustem', timur: 'sergey-ch', viktor: 'eduard', vladimir: 'sergey-ch' };
export function renameStaff(cards) {
  const current = id => TOOK_PLACE[id] ?? id;
  for (const { task, runs } of cards) { task.executorEmployeeId = current(task.executorEmployeeId); runs.forEach(r => { r.employeeId = current(r.employeeId); }); }
  return cards;
}
const HOUR = 3600000;
const id = () => crypto.randomUUID();
let eventId = 1;
// script: [hours ago, kind, text, role?]; 'run' opens a run that lasts until the next line.
function card(now, boardId, position, title, prompt, script, extra = {}) {
  const taskId = id(), events = [], runs = [];
  const people = staffOf(boardId), executor = people[position % people.length], critic = people[(position + 1) % people.length];
  script.forEach(([ago, kind, text, state = 'Succeeded'], i) => {
    const at = new Date(now - ago * HOUR).toISOString();
    if (kind === 'run') {
      const next = script[i + 1], run = { id: id(), role: text, state: next ? state : 'Running', startedAt: at, finishedAt: next ? new Date(now - next[0] * HOUR).toISOString() : null, sessionId: `mock-${taskId.slice(0, 8)}-${text}`, runner: 'Mock', employeeId: text === 'Executor' ? executor : critic };
      runs.push(run); events.push({ id: eventId++, at, kind: 'started', author: 'system', text: `Запущен ${text} (Mock)`, runId: run.id });
    } else events.push({ id: eventId++, at, kind, author: kind === 'created' ? extra.by ? 'agent' : 'human' : script[i][3] ?? (kind === 'result' ? 'Executor' : 'Critic'), text });
  });
  const active = runs.findLast(r => r.state === 'Running');
  return { task: { id: taskId, boardId, title, prompt, criteria: extra.criteria ?? '', source: extra.source ?? null, stage: extra.stage, position: position * 1024, dependencyIds: (extra.after ?? []).map(c => c.task.id), attachmentIds: [], humanReview: !!extra.humanReview, paused: !!extra.paused, blocker: extra.blocker ?? null, reworks: extra.reworks ?? 0, version: 1, parentId: extra.by?.[0].task.id ?? null, createdByRunId: extra.by ? extra.by[0].runs[extra.by[1]].id : null, mock: true, repositoriesJson: '[]', linksJson: '[]', resultJson: extra.summary ? JSON.stringify({ summary: extra.summary }) : null, activeRunId: active?.id ?? null, until: active ? now + (extra.seconds ?? 90) * 1000 : 0, executorEmployeeId: runs.length ? executor : null, createdAt: new Date(now - script[0][0] * HOUR).toISOString() }, events, runs };
}
const NEW = 'Задача добавлена в To Do';
// Cards that gave birth to other cards: a team lead splits an order, a watcher turns remarks into work.
export function seedFamilies(now) {
  const add = (...args) => { const c = card(now, ...args); cards.push(c); return c; }, cards = [];
  const checked = (from, ok = 'Критерии выполнены') => [[from, 'run', 'Critic'], [from - .3, 'accepted', ok]];

  const lead = add('teamlead', 5, 'Провести новый каталог через все команды', 'Разложи поручение на карточки, дождись их и сведи итог.',
    [[9, 'created', NEW], [8.9, 'run', 'Executor'], [8.4, 'result', 'Карточки заведены, порядок задан зависимостями'], ...checked(8.3, 'Требования покрыты без дублей')], { stage: 'Validation', criteria: 'Все дочерние карточки закрыты.' });
  const api = add('backend', 1, 'Каталог: отдать товары постранично', 'Добавь постраничную выдачу и фильтр по разделу.',
    [[8.35, 'created', NEW], [8.2, 'run', 'Executor'], [7.4, 'result', 'Выдача готова'], [7.3, 'run', 'Critic'], [7, 'rework', 'Нет теста на пустой раздел'], [6.9, 'run', 'Executor'], [6.5, 'result', 'Тест добавлен'], ...checked(6.4), [6, 'accepted', 'Принято', 'human'], [5.9, 'run', 'Validator'], [5.6, 'validated', 'Проверено на стенде', 'Validator']], { by: [lead, 0], stage: 'Done', humanReview: true, reworks: 1, summary: 'Постраничная выдача работает.' });
  const prices = add('backend', 2, 'Каталог: пересчитать цены со скидкой', 'Скидка считается на сервере и приходит вместе с товаром.',
    [[8.34, 'created', NEW], [8.1, 'run', 'Executor', 'Failed'], [7.9, 'run', 'Executor'], [7.2, 'result', 'Расчёт перенесён'], [7.1, 'run', 'Critic'], [6.8, 'rework', 'Округление расходится с кассой'], [6.7, 'run', 'Executor'], [6.2, 'result', 'Округление исправлено'], [6.1, 'run', 'Critic'], [5.8, 'rework', 'Не покрыт возврат товара'], [5.7, 'run', 'Executor'], [5.2, 'result', 'Возврат покрыт'], ...checked(5.1), [4.7, 'run', 'Validator'], [4.4, 'validated', 'Суммы совпали с кассой', 'Validator']], { by: [lead, 0], stage: 'Done', reworks: 2, summary: 'Цены совпадают с кассой.' });
  const page = add('frontend', 1, 'Каталог: собрать страницу списка', 'Собери страницу по макету, данные — из новой выдачи.',
    [[8.33, 'created', NEW], [5.5, 'run', 'Executor'], [4.6, 'result', 'Страница собрана'], [4.5, 'run', 'Critic'], [4.1, 'accepted', 'Соответствует макету'], [4, 'run', 'Validator'], [3.6, 'validated', 'Проверено на стенде', 'Validator']], { by: [lead, 0], after: [api], stage: 'Done', summary: 'Страница списка готова.' });
  const watch = add('watch', 4, 'Надзор за PR со страницей каталога', 'Замечания из обсуждения заводи отдельными карточками.',
    [[4.55, 'created', NEW], [4.4, 'run', 'Executor'], [3.4, 'result', 'Одно замечание, заведена карточка'], ...checked(3.3), [2.9, 'run', 'Validator'], [2.7, 'validated', 'Обсуждение закрыто', 'Validator']], { by: [page, 0], stage: 'Done', summary: 'Новых замечаний нет.' });
  add('frontend', 2, 'Замечание к PR: список прыгает при загрузке', 'Зарезервируй место под картинки.',
    [[3.8, 'created', NEW], [3.5, 'run', 'Executor'], [3.1, 'result', 'Место под картинки задано'], [3, 'run', 'Critic'], [2.8, 'rework', 'На телефоне всё ещё прыгает'], [.04, 'run', 'Executor']], { by: [watch, 0], stage: 'InWork', reworks: 1, seconds: 200 });
  const test = add('testing', 1, 'Каталог: пройти сценарии поиска и фильтра', 'Пройди сценарии на стенде и приложи доказательства.',
    [[8.32, 'created', NEW], [3.2, 'run', 'Executor'], [2.4, 'result', 'Сценарии пройдены'], [.03, 'run', 'Critic']], { by: [lead, 0], after: [page], stage: 'AgentReview', seconds: 160 });
  const guide = add('generalist', 6, 'Каталог: обновить справку для поддержки', 'Опиши новые фильтры и частые вопросы.', [[8.31, 'created', NEW]], { by: [lead, 0], after: [test], stage: 'ToDo' });
  lead.task.dependencyIds = [api, prices, page, test, guide].map(c => c.task.id);

  const errors = add('watch', 5, 'Проследить за ошибками после выпуска', 'Сравни число ошибок до и после. На каждую новую причину заведи карточку.',
    [[21, 'created', NEW], [20.8, 'run', 'Executor'], [20, 'result', 'Найдена одна новая причина'], ...checked(19.9), [19.5, 'run', 'Validator'], [19.2, 'validated', 'Подтверждено журналом', 'Validator']], { stage: 'Done', summary: 'Одна новая причина, карточка заведена.' });
  add('backend', 3, 'Не терять соединение при долгой выгрузке', 'Причина и строка журнала — в карточке наблюдения.',
    [[20.2, 'created', NEW], [19.8, 'run', 'Executor'], [18.9, 'result', 'Соединение поддерживается'], ...checked(18.8), [18.4, 'accepted', 'Принято', 'human'], [18.3, 'run', 'Validator'], [18, 'validated', 'Выгрузка дошла до конца', 'Validator']], { by: [errors, 0], stage: 'Done', humanReview: true, summary: 'Долгая выгрузка больше не обрывается.' });
  return cards;
}
export function seedTasks(now) {
  return [
    ...seedFamilies(now),
    card(now, 'teamlead', 1, 'Разложить экспорт отчётов на задачи команде', 'Разбери поручение на самостоятельные карточки и разложи их по компетенциям. У каждой — задание и критерии готовности.', [[3, 'created', NEW], [.05, 'run', 'Executor']], { stage: 'InWork', seconds: 240, criteria: 'Каждая карточка проверяется отдельно, дублей нет.' }),
    card(now, 'teamlead', 2, 'Собрать итоги по выпуску 2.14', 'Сверь итоги дочерних карточек с критериями и сведи общий результат.', [[6, 'created', NEW], [5, 'run', 'Executor'], [4.2, 'result', 'Итоги собраны, один пункт без подтверждения'], [.03, 'run', 'Critic']], { stage: 'AgentReview', seconds: 180 }),
    card(now, 'teamlead', 3, 'Согласовать план миграции справочника подразделений', 'Подготовь план из шагов, которые можно откатить по одному.', [[20, 'created', NEW], [19, 'run', 'Executor'], [18, 'result', 'План из пяти шагов'], [17.9, 'run', 'Critic'], [17.4, 'rework', 'Нет шага отката для третьего этапа'], [9, 'run', 'Executor'], [8.1, 'result', 'Откат добавлен'], [8, 'run', 'Critic'], [7.5, 'accepted', 'Замечание закрыто']], { stage: 'InReview', humanReview: true, reworks: 1 }),
    card(now, 'teamlead', 4, 'Подготовить разбивку работ по уведомлениям', 'Разложи поручение по карточкам Backend, Frontend и QA.', [[1.5, 'created', NEW]], { stage: 'ToDo', paused: true }),
    card(now, 'generalist', 1, 'Обновить инструкцию по запуску сервиса', 'Проверь каждую команду из инструкции и поправь устаревшие.', [[8, 'created', NEW], [7, 'run', 'Executor'], [6.2, 'result', 'Три команды исправлены'], [6.1, 'run', 'Critic'], [5.6, 'accepted', 'Команды проверены'], [.04, 'run', 'Validator']], { stage: 'Validation', seconds: 210 }),
    card(now, 'generalist', 2, 'Разобрать падение ночной сборки', 'Найди причину и приложи доказательство: строку журнала и повторение.', [[14, 'created', NEW], [13, 'run', 'Executor'], [12, 'result', 'Причина — нехватка места'], [11.9, 'run', 'Critic'], [11.3, 'rework', 'Причина не подтверждена журналом'], [.02, 'run', 'Executor']], { stage: 'InWork', reworks: 1, seconds: 300 }),
    card(now, 'generalist', 3, 'Настроить сборку образа без кеша', 'Сборка не должна зависеть от прошлых слоёв.', [[10, 'created', NEW], [9, 'run', 'Executor'], [8, 'result', 'Сборка изменена'], [7.9, 'run', 'Critic'], [7.2, 'accepted', 'Изменение корректно'], [7.1, 'run', 'Validator', 'Failed'], [6.8, 'error', 'Валидатор: стенд недоступен']], { stage: 'Validation', blocker: 'Валидатор не дождался стенда. Повторите проверку, когда стенд поднимется.' }),
    card(now, 'generalist', 4, 'Привести названия ключей конфигурации к одному виду', 'Старые названия оставить рабочими до следующего выпуска.', [[2, 'created', NEW]], { stage: 'ToDo' }),
    card(now, 'generalist', 5, 'Проверить лицензии зависимостей', 'Составь таблицу лицензий и отметь спорные.', [[22, 'created', NEW], [21, 'run', 'Executor'], [20, 'result', 'Таблица готова'], [19.9, 'run', 'Critic'], [19.2, 'accepted', 'Список полный'], [19, 'run', 'Validator'], [18.6, 'validated', 'Проверка пройдена']], { stage: 'Done', summary: 'Все лицензии разрешают использование в продукте.' }),
    card(now, 'watch', 1, 'Следить за замечаниями в PR по экспорту отчётов', 'Проверяй обсуждение по будильнику. Новые замечания — отдельными карточками.', [[5, 'created', NEW], [.03, 'run', 'Executor']], { stage: 'InWork', seconds: 270 }),
    card(now, 'watch', 2, 'Проверить, что выкладка на стенд завершилась', 'Подтверди версию сервиса на стенде.', [[1, 'created', NEW]], { stage: 'ToDo' }),
    card(now, 'watch', 3, 'Проверить отклики после обновления API', 'Сравни число ошибок до и после обновления.', [[52, 'created', NEW], [51, 'run', 'Executor'], [50, 'result', 'Ошибок не прибавилось'], [49.9, 'run', 'Critic'], [49.5, 'accepted', 'Данные за оба периода есть'], [49.4, 'run', 'Validator'], [49, 'validated', 'Проверка пройдена']], { stage: 'Done', summary: 'Число ошибок после обновления не изменилось.' })
  ];
}

const INSTRUCTIONS = {
  teamlead: ['Ты тимлид поручения. Большую задачу разбери на самостоятельные карточки и разложи их по компетенциям. У каждой обязательны задание и критерии готовности. Чужие карточки не трогай. Когда дочерние карточки закроются, сверь итоги с критериями поручения и сведи общий результат через submit_result.', 'Ты независимый критик. Используй task-critique. Проверь разложение: карточки покрывают поручение без потерь и дублей, у каждой есть критерии готовности, итог сложен из фактических результатов.'],
  generalist: ['Ты универсальный исполнитель. Берёшь задачи без явной компетенции: документацию, сборку, мелкие исправления. Держись границ задачи и подтверждай результат проверкой.', 'Ты независимый критик. Не исправляй результат. Проверь требования, доказательства и то, что исполнитель не вышел за границы задачи.'],
  watch: ['Ты наблюдатель. Проверяй внешнее событие по будильнику, замечания заводи отдельными карточками, итог давай только по прочитанному подтверждению.', 'Ты независимый критик. Проверь, что каждое замечание подтверждено источником и не заведено дважды.']
};
export const seedBoards = () => Object.fromEntries(COMPETENCIES.filter(c => !c.server).map(c => [c.id, { id: c.id, name: c.name, version: 1, executorLimit: 1, criticLimit: 1, reworkLimit: 3, model: '', approvalMode: 'default', compareEnabled: false, compareModelsJson: '[]', compareSince: null, defaultRepositoriesJson: '[]', executorInstructions: INSTRUCTIONS[c.id][0], criticInstructions: INSTRUCTIONS[c.id][1] }]));

const everyone = COMPETENCIES.map(c => c.id);
const JIRA = 'Правило Jira-веток: сначала прочитай тикет через свои инструменты и установи фактический тип. Story → feature/KEY-123; Bug → bugfix/KEY-123, где KEY-123 — точный ключ тикета, без кавычек и дополнительного суффикса. Только исполнитель переименовывает текущую служебную ветку в назначенном worktree командой git branch -m; не переключайся на чужую существующую ветку. Если имя занято, тип неясен, ссылка недоступна или в задаче несколько основных тикетов — request_clarification; не угадывай и не удаляй чужие ветки. Для других типов без отдельного правила сохраняй служебную ветку. Запиши ключ, подтверждённый тип и имя ветки в report_progress и итог. Критик проверяет это правило, не переименовывает ветки; ExecutorReply только отвечает.';
const block = (key, title, text) => ({ id: key, title, text, catalog: text, to: everyone, version: 1, changedAt: null });
const FRONT = (name, description, readonly) => `---\nname: ${name}\ndescription: ${description} для назначенной задачи Giga To Do; выбирается диспетчером, не для автоматического делегирования.\nmodel: inherit\napprovalMode: default\n${readonly ? 'disallowedTools:\n  - write_file\n  - edit\n' : ''}---\n`;
const agentFile = (name, title, text, readonly) => `${FRONT(name, title, readonly)}\n# ${title}\n\nПрофиль \`${name}\`. Основной исполнитель — отдельная main-сессия, которую запускает C#-сервис. Этот named-agent файл — совместимый шаблон, не команда создавать ещё одного исполнителя.\n\n${text}\n`;
const TITLES = { teamlead: 'Тимлид', generalist: 'Универсал', watch: 'Наблюдатель' };

// Initial content of the administration sections; edits are kept in localStorage.
export const SECTIONS = {
  limit: () => null,
  general: () => ({ text: JIRA }),
  blocks: () => [
    block('optional', 'Optional и границы', 'Optional не означает автоматически запустить; применяй только по назначению. Явно порученные архив, внешняя переписка и изменение навыков не запускаются по одной лишь ссылке. Гейты полного исходника обязательны. Границы задачи и стадий имеют приоритет над полным циклом навыка.'),
    block('catalog', 'Каталог запуска', 'Каталог запуска — рабочая копия репозитория задачи: его GIGACODE.md, AGENTS.md, навыки, субагенты и команды уже загружены Gigacode. Сначала прочитай agent-profile.json в текущей папке. Каталог не устанавливает пользовательские навыки и не разрешает скрытые инструменты. При несовпадении конфигурации и доступов не обходи ограничение.'),
    block('matrix', 'Матрица условная', 'Матрица условная: не выполняй все сценарии подряд. Выбери сценарии по фактической цели и структуре проекта, сообщи выбранные через report_progress. Для OpenSpec сначала openspec-context, один полный вход, без второго плана. Внешние навыки сначала обнаружить и прочитать; отсутствующий обязательный навык — request_clarification, а не имитация.'),
    block('tools', 'Политика инструментов', 'Политика инструментов: правки только в выделенных worktree. Сборки, тесты и публикации — по полномочиям проекта. Не отменять подтверждения исходных навыков. ' + JIRA),
    block('autonomy', 'Самостоятельность и прецедент', 'Самостоятельность — норма: технические решения принимай сам, отталкиваясь от уже принятых в кодовой базе. Сначала найди, как такое же решено рядом, и повтори тот же способ, назвав найденные места в прогрессе и итоге. request_clarification — только когда решение вне твоей компетенции: смысл требования, необратимое действие вне рабочей копии или недоступные доступы.')
  ],
  files: () => ({
    ...Object.fromEntries(Object.entries(INSTRUCTIONS).flatMap(([key, [executor, critic]]) => [[`${key}-critic.md`, agentFile(`${key}-critic`, `Критик: ${TITLES[key]}`, critic, true)], [`${key}-executor.md`, agentFile(`${key}-executor`, TITLES[key], executor)]])),
    'validation-executor.md': agentFile('validation-executor', 'Валидатор решения', 'Проверь принятое решение на стенде или в рабочей копии: воспроизведи критерии готовности и приложи доказательства. Исходники не меняй. Недоступный стенд — блокер, а не успешная проверка.', true)
  }),
  templates: () => ({
    teamlead: [
      { name: 'Фича: без аналитики (спека готова)', prompt: 'Разложи готовую спецификацию на карточки Backend, Frontend и QA. Ссылка на спецификацию: ', criteria: 'Каждое требование спецификации попало ровно в одну карточку.', humanReview: '' },
      { name: 'Фича: бэк + фронт (авто-мердж и деплой)', prompt: 'Проведи фичу через Backend и Frontend. После проверки критиком — мердж и выкладка на стенд.', criteria: 'Обе части работают вместе на стенде.', humanReview: '' },
      { name: 'Фича: бэк + фронт (фронт до выкатки)', prompt: 'Frontend делает работу на заглушках, не дожидаясь выкладки Backend.', criteria: '', humanReview: 'true' },
      { name: 'Фича: бэк + фронт (фронт после мерджа бэка)', prompt: 'Frontend начинает после мерджа Backend и генерирует клиент по готовому API.', criteria: '', humanReview: 'true' }
    ],
    backend: [{ name: 'Новый эндпоинт', prompt: 'Добавь эндпоинт. Метод и путь: \nЧто возвращает: \nКто может вызывать: ', criteria: 'Есть тесты на успешный ответ и на отказ в доступе.', humanReview: '' }],
    testing: [{ name: 'Проверка перед выпуском', prompt: 'Пройди основные сценарии выпуска и приложи доказательства.', criteria: 'По каждому сценарию указан результат.', humanReview: 'true' }]
  }),
  boardExtras: () => ({ teamlead: { outside: true, stand: false }, watch: { outside: true, stand: false } }),
  stand: () => ({ accounts: [] }),
  rules: () => [{ id: 'rule-secrets', scope: 'all', active: true, title: 'Общие правила: никаких секретов в коде и логах', text: 'Ключи, пароли и токены берутся из окружения. В журнал и в отчёт они не попадают даже частично.', audience: 'любой роли', except: 'нет', revisions: [{ at: new Date(Date.now() - 86400000).toISOString(), text: 'Правило создано' }] }],
  enrichment: () => ({}),
  enrichmentPath: () => '',
  chats: () => ({ notify: { on: false, peer: '' }, control: { on: false, peer: '', minutes: 15 }, reviewers: [{ name: 'Ревьюер Демо', bitbucket: '10000001', peer: 'demo-peer-01', since: new Date(Date.now() - 2 * 86400000).toISOString() }] }),
  skills: () => ({ custom: [], localLeft: 1, assigned: {} }),
  hidden: () => []
};
export const PROPOSALS = [
  { type: 'Шаблон задач', problem: 'В карточках часто не указывали, где лежит спецификация', solution: 'Добавить поле со ссылкой в шаблон', does: 'Дополнит шаблон этой компетенции' },
  { type: 'Правило', problem: 'Критик трижды возвращал работу без доказательств проверки', solution: 'Требовать вывод команды в итоге', does: 'Внесёт правило в инструкции исполнителя и критика' },
  { type: 'Навык', problem: 'Одинаковый разбор журналов повторяется вручную', solution: 'Описать шаги навыком', does: 'Создаст карточку-доработку' }
];
export const EXTRA_SKILLS = [
  { id: 'browser-fallback', description: 'Чтение данных в браузере, когда MCP их не отдал: зафиксировать промах и повтор, снять страницу через devtools; запись через интерфейс запрещена' },
  { id: 'ft-to-code', description: 'Вход в работу по ссылке на страницу требований: переносит proposal и specs дословно и передаёт работу выбранной цепочке' },
  { id: 'overwatch', description: 'Надзор за внешним событием: проверка по будильнику, карточки замечаний и итог только по прочитанному подтверждению' },
  { id: 'task-validation', description: 'Проверка принятого решения на стенде: воспроизвести критерии готовности и приложить доказательства' }
];
