import { useEffect, useState } from 'react';
import { api, parse } from '../api.js';
import { competency, isMockBoard } from '../competencies.js';
import { ModelCompare, Repository } from '../Forms.jsx';
import { useSection } from '../mock/server.js';
import { Field, MockMark, Select } from '../ui.jsx';

function AgentMatrix({ boardId, notify }) {
  const [data, setData] = useState(null);
  const open = async () => { try { setData(data ? null : await api('agent-catalog')); } catch (error) { notify(error.message); } };
  const profiles = data?.catalog.profiles.filter(p => p.boardId === boardId) ?? [];
  return <><p className="actions start"><button type="button" className="secondary small" aria-expanded={!!data} onClick={open}>Навыки и сценарии агентов</button></p>
    {data && <div id="agent-matrix"><p className="muted">Каталог {data.catalog.version} · {data.hash.slice(0, 12)}. Внешние навыки требуют настройки в Gigacode.</p>
      {!profiles.length && <p className="muted">В каталоге сервера пока нет профиля этой компетенции.</p>}
      {profiles.map(p => <details key={p.id} className="fold"><summary>{p.title} · {p.id}</summary>{p.scenarioIds.map(id => { const s = data.catalog.scenarios.find(s => s.id === id); return <div className="detail-section" key={id}><strong>{id}</strong><p>{s.when}</p><p>Порядок: {s.required.join(' → ')}</p><p className="muted">По необходимости: {s.optional.join(', ') || '—'}</p><p className="muted">{s.gate}</p></div>; })}</details>)}</div>}</>;
}
function Form({ board, dirty, saved, notify, reset }) {
  const [compare, setCompare] = useState(() => ({ enabled: !!board.compareEnabled, models: parse(board.compareModelsJson) }));
  const [repos, setRepos] = useState(() => parse(board.defaultRepositoriesJson).map(r => ({ ...r, key: crypto.randomUUID() })));
  const [models, setModels] = useState([]), [busy, setBusy] = useState(false), [extras, setExtras] = useSection('boardExtras');
  const extra = extras[board.id] ?? { outside: false, stand: true };
  useEffect(() => { api('models').then(r => setModels(r.models)).catch(error => notify(error.message)); }, [notify]);
  const touch = () => { dirty.current = true; };
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    const form = e.currentTarget, f = new FormData(form);
    const defaultRepositories = [...form.querySelectorAll('.repo-fields .repo')].map(el => {
      const get = name => el.querySelector(`[name=${name}]`).value;
      return { path: get('repoPath'), baseBranch: get('repoBase'), frontendCommand: get('repoCommand'), localUrl: get('repoLocal'), apiUrl: get('repoApi'), designUrl: get('repoDesign') };
    });
    try {
      const next = await api('boards/' + board.id, 'PUT', { version: board.version, executorLimit: Number(f.get('executorLimit')), criticLimit: Number(f.get('criticLimit')), reworkLimit: Number(f.get('reworkLimit')), model: f.get('model'), approvalMode: f.get('approvalMode'), compareEnabled: compare.enabled, compareModels: compare.models, executorInstructions: f.get('executorInstructions'), criticInstructions: f.get('criticInstructions'), defaultRepositories });
      setExtras({ ...extras, [board.id]: { outside: f.has('outside'), stand: f.has('stand') } });
      dirty.current = false; saved(); reset(next); notify(isMockBoard(board.id) ? 'Мок: настройки сохранены в этом браузере' : 'Настройки сохранены');
    } catch (error) { notify(error.message); } finally { setBusy(false); }
  }
  return <form id="settings-form" className="admin-plain" onSubmit={submit} onInput={touch}>
    <h2>Настройки агентов · {competency(board.id).name}{isMockBoard(board.id) && <MockMark />}</h2>
    <p className="muted">Лимиты, модель, инструкции и репозитории относятся к выбранной выше компетенции.</p>
    <AgentMatrix boardId={board.id} notify={notify} />
    <div className="form-grid"><Field label="Исполнители" name="executorLimit" value={board.executorLimit} type="number" min="1" max="100" required />
      <Field label="Критики" name="criticLimit" value={board.criticLimit} type="number" min="1" max="100" required />
      <Field label="Лимит возвратов" name="reworkLimit" value={board.reworkLimit} type="number" min="1" max="20" required />
      <div><Select key={models.length} label="Модель по умолчанию для доски" name="model" value={board.model}><option value="">Настройки Gigacode</option>{[...new Set([...models, ...(board.model ? [board.model] : [])])].map(m => <option key={m}>{m}</option>)}</Select><p className="muted">Её берут задачи доски, когда у самой задачи модель не выбрана.</p></div></div>
    <ModelCompare board={board} value={compare} onChange={value => { touch(); setCompare(value); }} notify={notify} />
    <Select label="Режим подтверждений Gigacode" name="approvalMode" value={board.approvalMode}>{['default', 'auto-edit', 'auto', 'plan'].map(m => <option key={m}>{m}</option>)}</Select>
    <p className="muted">Headless требует заранее настроенных разрешений. AUTO доступен не во всех окружениях.</p>
    <label className="check"><input type="checkbox" name="outside" defaultChecked={extra.outside} /> Запускать вне рабочей копии: без чужих инструкций и навыков <MockMark /></label>
    <label className="check"><input type="checkbox" name="stand" defaultChecked={extra.stand} /> Показывать данные стенда в промпте <MockMark /></label>
    <p className="muted">Первый флаг поднимает прогон в папке роли: GIGACODE.md, навыки и субагенты репозитория в контекст не загружаются, а сам репозиторий остаётся читаемым по своему пути. Снятый второй флаг убирает из промпта API стенда, команду локального фронта и файл учётной записи.</p>
    <Field label="Инструкции исполнителя" name="executorInstructions" value={board.executorInstructions} area />
    <Field label="Инструкции критика" name="criticInstructions" value={board.criticInstructions} area />
    <h3>Репозитории по умолчанию</h3><p className="muted">Путь указывается на компьютере бэкенда. Задача берёт этот список, если у неё нет своего.</p>
    <div className="repo-fields">{repos.map(r => <Repository key={r.key} value={r} remove={() => { touch(); setRepos(list => list.filter(item => item.key !== r.key)); }} />)}</div>
    <p className="actions start"><button type="button" className="secondary small" onClick={() => { touch(); setRepos(list => [...list, { key: crypto.randomUUID() }]); }}>＋ Репозиторий</button></p>
    <h3>Аккаунт и проект стенда по умолчанию <MockMark /></h3><p className="muted">Эту пару берут карточки доски, у которых свой выбор пуст.</p>
    <div className="form-grid"><div className="field"><label htmlFor="stand-account">Аккаунт стенда</label><select id="stand-account" disabled><option>Не выбран — прогоны идут без ссылки на проект</option></select></div><div className="field"><label htmlFor="stand-project">Проект стенда</label><select id="stand-project" disabled><option>Без проекта — только аккаунт</option></select><p className="muted">Проект выбирают после аккаунта</p></div></div>
    <p className="actions start"><button type="button" className="secondary small" onClick={() => notify('Мок: справочник стенда не подключён, обновлять нечего')}>Обновить справочник</button></p>
    <p className="muted">Справочник пуст: аккаунты и проекты появятся, когда к серверу подключат скрипт справочника.</p>
    <div className="actions"><button type="button" className="secondary" onClick={() => { dirty.current = false; reset(board); }}>Отменить правки</button><button type="submit" disabled={busy}>{busy ? 'Сохранение…' : 'Сохранить'}</button></div>
  </form>;
}
// The form keeps the version it was opened with: a change made elsewhere gives a conflict, not an overwrite.
export function BoardSettings({ board, ...props }) {
  const [state, setState] = useState({ board, n: 0 });
  return <Form key={state.n} board={state.board} reset={next => setState(s => ({ board: next, n: s.n + 1 }))} {...props} />;
}
