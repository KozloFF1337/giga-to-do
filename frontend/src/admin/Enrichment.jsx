import { useEffect, useRef, useState } from 'react';
import { date } from '../api.js';
import { competency } from '../competencies.js';
import { PROPOSALS } from '../mock/data.js';
import { useSection } from '../mock/server.js';
import { MockMark, Panel, toggleIn } from '../ui.jsx';

export function Enrichment({ boardId, notify }) {
  const [all, setAll] = useSection('enrichment'), [path, setPath] = useSection('enrichmentPath'), [draft, setDraft] = useState(path);
  const [busy, setBusy] = useState(false), [picked, setPicked] = useState([]), timer = useRef(0), { name } = competency(boardId);
  const { last, proposals = [] } = all[boardId] ?? {}, open = proposals.filter(p => p.status === 'Предложено');
  useEffect(() => () => clearTimeout(timer.current), []);
  const store = value => setAll(old => ({ ...old, [boardId]: value }));
  function analyze() {
    setBusy(true);
    timer.current = setTimeout(() => {
      const at = new Date().toISOString();
      store({ last: at, proposals: proposals.length ? proposals : PROPOSALS.map(p => ({ ...p, id: crypto.randomUUID(), status: 'Предложено', at, note: '' })) });
      setBusy(false); notify('Мок: предложения придуманы заранее, история карточек не читалась');
    }, 1500);
  }
  const patch = (ids, change) => store({ last, proposals: proposals.map(p => ids.includes(p.id) ? { ...p, ...change } : p) });
  return <>
    <div className="admin-plain split"><div><p className="eyebrow">ОБОГАЩЕНИЕ · АНАЛИЗ ИСТОРИИ ПО КОМПЕТЕНЦИИ<MockMark /></p><h2>Что мешало работе · {name}</h2><p className="muted">Агент читает историю карточек выбранной компетенции и её Pull Request и предлагает, что улучшить: шаблон задач, навык или правило в инструкциях. Чужие компетенции анализ не трогает.</p></div>
      <dl className="numbers"><div><dt>предложений</dt><dd>{proposals.length}</dd></div><div><dt>можно запустить</dt><dd>{open.length}</dd></div><div><dt>исправлено</dt><dd>{proposals.length - open.length}</dd></div></dl></div>
    <Panel eyebrow="ЗАПУСК АНАЛИЗА" title="Одна компетенция за раз" aside={<button disabled={busy} onClick={analyze}>{busy ? 'Анализируем…' : 'Анализировать историю'}</button>}><p className="muted">Анализ охватывает всю историю</p><p className="muted">Последний анализ {name}: {last ? date(last) : 'ещё не проводился'}</p></Panel>
    <Panel eyebrow="РЕПОЗИТОРИЙ" title="Куда смотреть и что обновлять"><p className="muted">Путь: {path ? <code>{path}</code> : 'определяется автоматически'}</p>
      <div className="inline wide"><input aria-label="Другой путь до репозитория" value={draft} placeholder="Другой путь до репозитория (пусто — определить автоматически)" onChange={e => setDraft(e.target.value)} /><button className="secondary" disabled={draft.trim() === path} onClick={() => { setPath(draft.trim()); notify('Мок: путь сохранён в этом браузере'); }}>Сохранить</button></div></Panel>
    <Panel eyebrow={`ПРЕДЛОЖЕНИЯ · ${name}`} title="Правила ролей и доработки" aside={<button disabled={!picked.length} onClick={() => { patch(picked, { status: 'Запущено (мок)' }); setPicked([]); notify('Мок: доработки отмечены запущенными, карточки не создавались'); }}>Запустить выбранное · {picked.length}</button>}>
      <div className="table-wrap"><table><thead><tr><th><span className="sr-only">Выбор</span></th><th>Тип</th><th>Проблема</th><th>Решение</th><th>Что сделает</th><th>Статус</th><th>Дата</th><th>Указание</th></tr></thead>
        <tbody>{proposals.map(p => <tr key={p.id}><td><input type="checkbox" aria-label={`Выбрать: ${p.problem}`} disabled={p.status !== 'Предложено'} checked={picked.includes(p.id)} onChange={() => setPicked(toggleIn(picked, p.id))} /></td><td>{p.type}</td><td>{p.problem}</td><td>{p.solution}</td><td>{p.does}</td><td><span className={`badge ${p.status === 'Предложено' ? 'amber' : 'green'}`}>{p.status}</span></td><td>{date(p.at)}</td><td><input aria-label={`Указание: ${p.problem}`} defaultValue={p.note} onBlur={e => e.target.value !== p.note && patch([p.id], { note: e.target.value })} /></td></tr>)}
          {!proposals.length && <tr><td colSpan="8" className="empty">У {name} предложений пока нет: они появляются после анализа истории этой компетенции</td></tr>}</tbody></table></div></Panel>
  </>;
}
