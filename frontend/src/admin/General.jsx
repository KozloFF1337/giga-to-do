import { useState } from 'react';
import { date } from '../api.js';
import { COMPETENCIES } from '../competencies.js';
import { useSection } from '../mock/server.js';
import { Panel, toggleIn } from '../ui.jsx';
import { TextFile } from './TextFile.jsx';

function Recipients({ value, onChange }) {
  return <fieldset className="recipients"><legend>Кому уходит</legend><div>{COMPETENCIES.map(c => <label key={c.id}><input type="checkbox" checked={value.includes(c.id)} onChange={() => onChange(toggleIn(value, c.id))} />{c.name}</label>)}</div></fieldset>;
}
const audience = to => to.length === COMPETENCIES.length ? 'всем компетенциям' : to.length ? COMPETENCIES.filter(c => to.includes(c.id)).map(c => c.name).join(', ') : 'никому';
function Block({ block, save, remove }) {
  const [to, setTo] = useState(block.to), store = patch => save({ ...block, ...patch, version: block.version + 1, changedAt: new Date().toISOString() });
  return <details className="fold" open><summary>{block.title} · {audience(block.to)}</summary>
    <TextFile label="Текст блока" value={block.text} saveLabel="Сохранить блок" changed={to.join() !== block.to.join()} onSave={text => text === null ? setTo(block.to) : store({ text, to })}
      extra={() => <><button type="button" className="secondary" disabled={!block.catalog || block.text === block.catalog} onClick={() => store({ text: block.catalog })}>Вернуть текст каталога</button><button type="button" className="secondary" onClick={() => confirm(`Удалить блок «${block.title}»?`) && remove()}>🗑 Удалить</button></>}><Recipients value={to} onChange={setTo} /></TextFile>
    <p className="muted">{block.changedAt ? `изменён ${date(block.changedAt)} · версия ${block.version}` : 'текст из каталога агентов'}</p></details>;
}
export default function General({ notify }) {
  const [general, setGeneral] = useSection('general'), [blocks, setBlocks] = useSection('blocks'), [files, setFiles] = useSection('files');
  const [draft, setDraft] = useState({ title: '', text: '', to: [] }), VALIDATOR = 'validation-executor.md';
  const done = text => notify(`Мок: ${text} Агенты этих изменений пока не получают.`);
  function create() {
    if (blocks.some(b => b.title === draft.title.trim())) return notify('Блок с таким заголовком уже есть');
    setBlocks([...blocks, { ...draft, title: draft.title.trim(), id: crypto.randomUUID(), catalog: null, version: 1, changedAt: new Date().toISOString() }]); setDraft({ title: '', text: '', to: [] }); done('блок создан.');
  }
  return <>
    <Panel title="Общая инструкция" mock><TextFile key={general.text} label="Текст инструкции" value={general.text} onSave={text => { if (text !== null) { setGeneral({ text }); done('инструкция сохранена.'); } }} /><p className="muted">действует для всех компетенций</p></Panel>
    <Panel title="Блоки системного промпта" mock>{blocks.map(b => <Block key={b.id + b.version} block={b} save={next => { setBlocks(list => list.map(x => x.id === b.id ? next : x)); done('блок сохранён.'); }} remove={() => setBlocks(list => list.filter(x => x.id !== b.id))} />)}</Panel>
    <Panel title="Новый блок системного промпта" mock>
      <label className="text-label" htmlFor="block-title">Заголовок</label><input id="block-title" value={draft.title} placeholder="Например: «Правила ревью»" onChange={e => setDraft({ ...draft, title: e.target.value })} />
      <label className="text-label" htmlFor="block-text">Текст блока</label><textarea id="block-text" rows="7" value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} />
      <Recipients value={draft.to} onChange={to => setDraft({ ...draft, to })} />
      <div className="actions start"><button disabled={!draft.title.trim() || !draft.text.trim() || !draft.to.length} onClick={create}>Создать блок</button></div></Panel>
    <Panel eyebrow="АГЕНТ ВАЛИДАТОР" title={`Файл agents/${VALIDATOR}`} mock><p className="muted">Один файл на все компетенции: шаблон агента-валидатора из папки <code>agents/</code> расширения giga-todo. Прогон получает его файлом <code>.gigacode/agents</code> своего каталога запуска; текст правится здесь и сохраняется в тот же файл.</p>
      <TextFile key={files[VALIDATOR]} label={`Содержимое файла ${VALIDATOR}`} rows={12} value={files[VALIDATOR]} onSave={text => { if (text !== null) { setFiles({ ...files, [VALIDATOR]: text }); done('файл сохранён в браузере.'); } }} /><p className="muted">файл {VALIDATOR} · действует для всех компетенций</p></Panel>
  </>;
}
