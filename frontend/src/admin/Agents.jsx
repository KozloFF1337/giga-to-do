import { useRef, useState } from 'react';
import { api } from '../api.js';
import { competency } from '../competencies.js';
import { AuthenticationSettings } from '../AuthenticationSettings.jsx';
import { useSection } from '../mock/server.js';
import { CompetencyBar, Panel } from '../ui.jsx';
import { BoardSettings } from './BoardSettings.jsx';
import { Enrichment } from './Enrichment.jsx';
import { Rules } from './Rules.jsx';
import { TextFile } from './TextFile.jsx';

// Real agent files of the extension in this repository; edits stay in the browser.
const FILES = Object.fromEntries(Object.entries(import.meta.glob('../../../extensions/giga-todo/agents/*.md', { query: '?raw', import: 'default', eager: true })).map(([path, text]) => [path.split('/').at(-1), text]));

function Limit({ runtime, saved, notify }) {
  const [limit, setLimit] = useSection('limit'), current = limit ?? runtime.agentLimit ?? 10, [value, setValue] = useState(null), draft = value ?? current;
  return <Panel eyebrow="ПАРАЛЛЕЛЬНАЯ РАБОТА" title="Сколько агентов работают сразу" mock>
    <label className="text-label strong" htmlFor="agent-limit">Агентов одновременно</label>
    <div className="inline"><input id="agent-limit" type="number" min="1" max="100" value={draft} onChange={e => setValue(e.target.value)} /><button disabled={Number(draft) === current || !(draft >= 1 && draft <= 100)} onClick={() => { setLimit(Number(draft)); setValue(null); saved(); notify('Мок: новое число видно в шапке, сервер свой предел не изменил.'); }}>Применить</button></div>
    <p className="muted">Сейчас работают {runtime.activeAgents} из {current}.</p>
    <p className="muted">Общий потолок на всех досках и обеих ролях. Сервер пока берёт его из настройки запуска: {runtime.serverLimit ?? '—'}.</p></Panel>;
}
function Export({ notify }) {
  return <Panel eyebrow="НАСТРОЙКИ АГЕНТОВ В GIT" title="Выгрузка настроек в репозиторий" mock>
    <p className="muted">Инструкции компетенций, общие инструкции и блоки промпта, правила ревью и файлы agents/*.md выгружаются в ветку от origin/main. PR откройте в Bitbucket — после мерджа настройки приедут на стенд при перезапуске сервиса.</p>
    <div className="actions start"><button className="secondary small" onClick={() => notify('Мок: ветка не создавалась, в Bitbucket ничего не отправлено.')}>Перенести настройки в Bitbucket</button></div></Panel>;
}
function Templates({ boardId, notify }) {
  const [all, setAll] = useSection('templates'), [edit, setEdit] = useState(null), list = all[boardId] ?? [];
  const store = next => setAll({ ...all, [boardId]: next });
  function submit(e) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); f.name = f.name.trim();
    if (list.some((t, i) => t.name === f.name && i !== edit)) return notify('Шаблон с таким названием уже есть');
    store(edit === list.length ? [...list, f] : list.map((t, i) => i === edit ? f : t)); setEdit(null); notify('Мок: шаблон сохранён в этом браузере и доступен в форме новой задачи');
  }
  const t = list[edit] ?? {};
  return <Panel title="Шаблоны задач" mock className="compact"><p className="muted">Шаблон подставляет свои поля в форму новой карточки. Название — его ключ на доске: двух шаблонов с одинаковым именем не бывает. Пустое поле шаблона ничего не задаёт — оно не трогает то, что уже набрано в форме.</p>
    <ul className="template-list">{list.map((t, i) => <li key={t.name}><span>{t.name}</span><button className="secondary small" onClick={() => setEdit(i)}>Изменить</button><button className="secondary small" onClick={() => { if (confirm(`Удалить шаблон «${t.name}»?`)) { store(list.filter((_, j) => j !== i)); setEdit(null); } }}>🗑 Удалить</button></li>)}{!list.length && <li className="muted">У {competency(boardId).name} шаблонов пока нет</li>}</ul>
    {edit === null ? <button className="secondary small" onClick={() => setEdit(list.length)}>＋ Шаблон</button> : <form key={edit} className="fold" onSubmit={submit}>
      <div className="form-grid"><label className="field">Название<input name="name" defaultValue={t.name} required /></label><label className="field">Кто проверяет<select name="humanReview" defaultValue={t.humanReview}><option value="">Не задавать</option><option value="false">Агент-критик</option><option value="true">Человек</option></select></label></div>
      <label className="field">Описание задачи · промпт<textarea name="prompt" defaultValue={t.prompt} /></label><label className="field">Критерии готовности<textarea name="criteria" defaultValue={t.criteria} /></label>
      <div className="actions"><button type="button" className="secondary" onClick={() => setEdit(null)}>Отменить</button><button>Сохранить шаблон</button></div></form>}</Panel>;
}
function AgentFiles({ boardId, notify }) {
  const [saved, setSaved] = useSection('files'), { name } = competency(boardId);
  return <Panel eyebrow="ИНСТРУКЦИИ АГЕНТОВ" title={`${name} agents/`} mock><p className="muted">Файлы компетенции из папки расширения <code>extensions/giga-todo/agents</code>. Прогон получает файл субагентом роли в <code>.gigacode/agents</code> своего каталога.</p>
    {['critic', 'executor'].map(role => { const file = `${boardId}-${role}.md`, text = saved[file] ?? FILES[file] ?? ''; return <details className="fold" key={file} open><summary>{file}</summary><TextFile key={text} label={`Содержимое файла ${file}`} rows={12} value={text} onSave={next => { if (next !== null) { setSaved({ ...saved, [file]: next }); notify('Мок: текст сохранён в этом браузере, файл на диске не менялся'); } }} /></details>; })}</Panel>;
}
export default function Agents({ boards, runtime, saved, notify }) {
  const [boardId, setBoardId] = useState('backend'), dirty = useRef(false), board = boards.find(b => b.id === boardId);
  function choose(id) {
    if (id === boardId || dirty.current && !confirm('Настройки компетенции изменены, но не сохранены. Уйти без сохранения?')) return;
    dirty.current = false; setBoardId(id);
  }
  return <>
    <Limit runtime={runtime} saved={saved} notify={notify} />
    <Export notify={notify} />
    <div className="panel strip"><CompetencyBar selected={boardId} onToggle={choose} label="Компетенция" /></div>
    <AuthenticationSettings notify={notify} />
    <div data-tone={boardId}>
    {board ? <BoardSettings key={boardId} board={board} dirty={dirty} saved={saved} notify={notify} /> : <p className="muted">Загрузка настроек…</p>}
    <Templates key={'t' + boardId} boardId={boardId} notify={notify} />
    <AgentFiles key={'f' + boardId} boardId={boardId} notify={notify} />
    <Rules key={'r' + boardId} boardId={boardId} notify={notify} />
    <Enrichment key={'e' + boardId} boardId={boardId} notify={notify} />
    </div>
  </>;
}
