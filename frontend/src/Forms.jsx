import { useEffect, useRef, useState } from 'react';
import { api, date, days, formRequest, localDate, parse } from './api.js';
import { COMPETENCIES, isMockBoard, isMockCard } from './competencies.js';
import { readSection } from './mock/server.js';
import { Dependencies, Field, MockMark, Select } from './ui.jsx';
import { AttachmentPicker } from './Attachments.jsx';
import { modelCycle } from './compare-model.js';

export function TaskForm({ boardId: initial, boards, options, schedule, recurring, close, saved, notify }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState([]);
  const s = schedule || {};
  const [boardId, setBoardId] = useState(initial), board = boards.find(b => b.id === boardId);
  const templates = readSection('templates')[boardId] ?? [];
  // A template fills only its own non-empty fields and leaves the rest of the form as typed.
  function applyTemplate(name) {
    const t = templates.find(t => t.name === name);
    if (t) for (const field of ['prompt', 'title', 'criteria', 'humanReview']) if (t[field]) ref.current.elements[field].value = t[field];
  }
  const [attachmentIds, setAttachmentIds] = useState(() => s.attachmentIds || []);
  const [uploading, setUploading] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy || uploading) return;
    setBusy(true);
    try {
      const request = formRequest(ref.current, board, s);
      request.attachmentIds = attachmentIds;
      const path = recurring ? `schedules${s.id ? `/${s.id}?version=${s.version}` : ''}` : 'tasks';
      const result = await api(path, s.id ? 'PUT' : 'POST', request);
      saved(); close(); notify(result?.created === false ? 'Такая задача уже существует' : 'Сохранено');
    } catch (error) { notify(error.message); } finally { setBusy(false); }
  }
  async function showPreview() {
    try { setPreview(await api('schedules/preview', 'POST', formRequest(ref.current, board, s))); }
    catch (error) { notify(error.message); }
  }
  return <form id="task-form" ref={ref} data-schedule={recurring} onSubmit={submit}>
    <div className="form-grid"><div className="field"><label htmlFor="task-board">Компетенция</label><select id="task-board" value={boardId} disabled={!!s.id} onChange={e => setBoardId(e.target.value)}>{COMPETENCIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      {!recurring && <div className="field"><label htmlFor="task-template">Шаблон <MockMark /></label><select key={boardId} id="task-template" defaultValue="" disabled={!templates.length} onChange={e => applyTemplate(e.target.value)}><option value="">{templates.length ? 'Без шаблона' : 'Шаблонов нет'}</option>{templates.map(t => <option key={t.name}>{t.name}</option>)}</select></div>}</div>
    <Field label="Описание задачи · промпт" name="prompt" value={s.prompt} area required maxLength={100000} />
    <Field label="Название · необязательно" name="title" value={s.title} />
    <Field label="Критерии готовности" name="criteria" value={s.criteria} area />
    <section className="form-group"><h3>Вложения</h3><AttachmentPicker ids={attachmentIds} onChange={setAttachmentIds} disabled={busy} onBusy={setUploading} notify={notify} /></section>
    <section className="form-group"><h3>Проверка и контекст</h3><div className="form-grid"><Field label="Источник · необязательно" name="source" value={s.source || ''} />
      <Select label="Кто проверяет результат" name="humanReview" value={String(s.humanReview || false)}><option value="false">Агент-критик</option><option value="true">Человек</option></Select></div>
    <Field label="Ссылки · по одному URL на строку" name="links" value={parse(s.linksJson).map(l => l.url).join('\n')} area />
    <label className="check"><input type="checkbox" name="overrideRepos" defaultChecked={!!s.id} /> Задать репозитории вместо настроек компетенции</label>
    <Field label="Пути репозиториев · по одному на строку; пусто — без репозитория" name="repositories" value={parse(s.repositoriesJson).map(r => r.path).join('\n')} area /></section>
    <Dependencies options={isMockBoard(boardId) ? options : options.filter(o => !isMockCard(o))} selected={s.dependencyIds} />
    {recurring && <section className="form-group"><h3>Расписание</h3>
      <div className="form-grid"><Field label="Интервал: дни" name="daysInterval" value={Math.floor((s.intervalHours || 24) / 24)} type="number" min="0" max="3650" />
        <Field label="Интервал: часы" name="hoursInterval" value={(s.intervalHours || 24) % 24} type="number" min="0" max="87600" />
        <Field label="Первый слот" name="startAt" value={localDate(s.startAt || new Date(Date.now() + 3600000))} type="datetime-local" required />
        <Field label="Часовой пояс" name="timeZone" value={s.timeZone || 'Europe/Moscow'} /></div>
      <p className="muted">Дата вводится в часовом поясе браузера. Фильтр дней применяется в указанном часовом поясе.</p>
      <div className="days">{[1, 2, 3, 4, 5, 6, 0].map(d => <label key={d}><input type="checkbox" name="day" value={d} defaultChecked={(s.days || [1, 2, 3, 4, 5]).includes(d)} />{days[d]}</label>)}</div>
      <p className="actions start"><button type="button" className="secondary small" onClick={() => ref.current.querySelectorAll('input[name=day]').forEach(i => { i.checked = [1, 2, 3, 4, 5].includes(Number(i.value)); })}>Будни</button>
        <button type="button" className="secondary small" onClick={showPreview}>Ближайшие запуски</button></p>
      <div id="preview" className="preview">{preview.map(s => <div key={s}>{date(s)}</div>)}</div>
    </section>}
    <div className="actions sticky"><button type="button" className="secondary" disabled={busy || uploading} onClick={close}>Отмена</button><button type="submit" disabled={busy || uploading}>{busy ? 'Сохранение…' : s.id ? 'Сохранить' : 'Создать'}</button></div>
  </form>;
}

export function Repository({ value, remove }) {
  return <div className="repo"><Field label="Локальный путь к репозиторию" name="repoPath" value={value.path} placeholder="Абсолютный путь на компьютере бэкенда" required />
    <Field label="Базовая ветка" name="repoBase" value={value.baseBranch || 'HEAD'} />
    <div className="form-grid"><Field label="Команда frontend" name="repoCommand" value={value.frontendCommand} /><Field label="Локальный URL" name="repoLocal" value={value.localUrl} /></div>
    <Field label="API стенда" name="repoApi" value={value.apiUrl} /><Field label="Ссылка на дизайн" name="repoDesign" value={value.designUrl} />
    <button type="button" className="danger small" onClick={remove}>Убрать</button></div>;
}
// Model comparison (A/B) block of board settings: models from the catalog and their task shares.
export function ModelCompare({ board, value, onChange, notify }) {
  const [catalog, setCatalog] = useState([]);
  useEffect(() => { api('models').then(r => setCatalog(r.models)).catch(error => notify(error.message)); }, [notify]);
  const { enabled, models } = value;
  const set = patch => onChange({ ...value, ...patch });
  const update = (i, patch) => set({ models: models.map((m, j) => j === i ? { ...m, ...patch } : m) });
  const options = name => [...new Set([...catalog, ...(name ? [name] : [])])];
  const free = catalog.filter(m => !models.some(x => x.model === m));
  const add = () => set({ models: [...models, { model: free[0] ?? '', weight: 1 }] });
  // First enable: start with the board's own model (if it is in the catalog) against the next one, 1:1.
  const toggle = on => {
    if (!on || models.length >= 2) return set({ enabled: on });
    const first = catalog.includes(board.model) ? board.model : catalog[0];
    set({ enabled: true, models: [first, catalog.find(m => m !== first)].filter(Boolean).map(model => ({ model, weight: 1 })) });
  };
  const cycle = modelCycle(models);
  const total = models.reduce((sum, m) => sum + (m.weight || 0), 0);
  return <fieldset className="model-compare">
    <legend>Сравнение моделей</legend>
    <label className="check"><input type="checkbox" checked={enabled} onChange={e => toggle(e.target.checked)} /> Включить на этой доске</label>
    <p className="muted">Каждая новая задача по очереди получает следующую модель. Исполнитель, ответы и критик задачи работают на одной модели — они проверяются вместе. Уже начатые задачи модель не меняют. Результаты — во вкладке «Сравнительный анализ».</p>
    {enabled && <>
      <div className="compare-rows">{models.map((m, i) => <div key={i} className="compare-row">
        <label>Модель <select value={m.model} onChange={e => update(i, { model: e.target.value })}>{options(m.model).map(o => <option key={o} value={o} disabled={o !== m.model && models.some(x => x.model === o)}>{o}</option>)}</select></label>
        <label>Доля <input type="number" min="1" max="10" value={m.weight} onChange={e => update(i, { weight: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} /></label>
        <span className="muted">{total ? Math.round(100 * m.weight / total) : 0}% задач</span>
        <button type="button" className="danger small" disabled={models.length <= 2} onClick={() => set({ models: models.filter((_, j) => j !== i) })}>Убрать</button>
      </div>)}</div>
      <button type="button" className="secondary small" disabled={!free.length || models.length >= 6} onClick={add}>＋ Модель</button>
      {cycle.length > 0 && <p className="muted">Порядок: {cycle.join(' → ')} → … (повторяется)</p>}
    </>}
  </fieldset>;
}

export function ScheduleHistory({ slots, openTask }) {
  return slots.length ? slots.map(s => <p key={s.id}>{date(s.at)} · {s.state === 'created' ? 'Создан экземпляр' : 'Пропущено во время простоя'} {s.taskId && <button className="secondary small" onClick={() => openTask(s.taskId)}>Открыть</button>}</p>) : <p className="muted">Слотов пока нет</p>;
}
