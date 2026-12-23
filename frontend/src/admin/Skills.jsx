import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { EXTRA_SKILLS } from '../mock/data.js';
import { useSection } from '../mock/server.js';
import { MockMark, Panel, toggleIn } from '../ui.jsx';
import { defaultSkills, parseSkill, PROTOCOL, TARGETS } from './skills-model.js';

const SAMPLE = '---\nname: moya-shema\ndescription: Когда применять этот скилл\n---\n\nШаги.';
const LOCAL = { id: 'release-notes', description: 'Собрать заметки о выпуске из принятых карточек', text: '' };
function Library({ store, setStore, known, notify }) {
  const [text, setText] = useState(''), { skill, hint } = parseSkill(text), taken = skill && known.includes(skill.id);
  const add = (item, patch = {}) => setStore({ ...store, ...patch, custom: [...store.custom, item] });
  return <Panel eyebrow="БИБЛИОТЕКА НАВЫКОВ" title="Свои скиллы" mock><p className="muted">Вставьте текст, который лежал бы в SKILL.md: имя и описание берутся из frontmatter, их же навык получает в каталоге запуска.</p>
    <textarea className="mono" rows="9" aria-label="Текст SKILL.md" value={text} placeholder={SAMPLE} spellCheck={false} onChange={e => setText(e.target.value)} />
    <p className="muted" role="status">{taken ? `Навык ${skill.id} уже есть` : hint}</p>
    <div className="actions start"><button disabled={!skill || taken} onClick={() => { add(skill); setText(''); notify(`Мок: скилл ${skill.id} добавлен в этом браузере`); }}>Создать скилл</button>
      <button className="secondary" disabled={!store.localLeft} onClick={() => { add(LOCAL, { localLeft: 0 }); notify('Мок: добавлен пример локального скилла, папки на диске не читались'); }}>Перенести локальные скиллы · {store.localLeft}</button></div></Panel>;
}
export default function Skills({ notify }) {
  const [store, setStore] = useSection('skills'), [data, setData] = useState(null), [error, setError] = useState(''), [key, setKey] = useState(TARGETS[0].key), [search, setSearch] = useState(''), [draft, setDraft] = useState(null);
  useEffect(() => { api('agent-catalog').then(setData).catch(e => setError(e.message)); }, []);
  const skills = useMemo(() => [...(data?.catalog.skills ?? []), ...EXTRA_SKILLS, ...store.custom].sort((a, b) => a.id.localeCompare(b.id)), [data, store.custom]);
  const target = TARGETS.find(t => t.key === key), base = data ? defaultSkills(data.catalog, target) : [], saved = store.assigned[key] ?? base, chosen = draft ?? saved;
  const added = chosen.filter(id => !base.includes(id)).length, removed = base.filter(id => !chosen.includes(id)).length, dirty = [...chosen].sort().join() !== [...saved].sort().join();
  const found = skills.filter(s => `${s.id} ${s.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  function choose(next) { if (dirty && !confirm('Набор изменён, но не сохранён. Уйти без сохранения?')) return; setDraft(null); setKey(next); }
  return <>
    <Library store={store} setStore={setStore} known={skills.map(s => s.id)} notify={notify} />
    <section className="panel"><div className="panel-head"><div><p className="eyebrow">СКАЗАНО АДМИНИСТРАТОРОМ<MockMark /></p><h2>Навыки по доскам и ролям</h2></div>
      <p className="muted aside">{data && `Каталог ${data.catalog.version} · ${data.hash.slice(0, 12)}. `}Карточка навыка переключается нажатием: зелёные назначены роли, светлые — нет. Снять навыки протокола нельзя: без них прогон не сдаст карточку.</p></div>
      <div className="targets" role="group" aria-label="Компетенция и роль">{TARGETS.map(t => <button key={t.key} className={t.key === key ? 'active' : ''} aria-pressed={t.key === key} onClick={() => choose(t.key)}>{t.label}</button>)}</div>
      {error ? <p className="notice error">Каталог не загрузился: {error}</p> : !data ? <p className="empty">Загрузка каталога…</p> : <>
        <div className="inline wide skill-tools"><input type="search" aria-label="Поиск навыка" placeholder="Поиск по названию или описанию" value={search} onChange={e => setSearch(e.target.value)} /><span className="muted">{chosen.length} из {skills.length} навыков · выбрано вручную {added}, снято {removed}</span><button disabled={!dirty} onClick={() => { setStore({ ...store, assigned: { ...store.assigned, [key]: chosen } }); setDraft(null); notify('Мок: набор сохранён в этом браузере, агенты его пока не получают'); }}>Сохранить набор</button></div>
        <div className="skill-grid">{found.map(s => { const on = chosen.includes(s.id), locked = PROTOCOL[target.role].includes(s.id); return <button key={s.id} className={`skill ${on ? 'active' : ''}`} aria-pressed={on} aria-disabled={locked} title={locked ? 'Навык протокола: снять нельзя' : undefined} onClick={() => locked ? notify('Навык протокола снять нельзя: без него прогон не сдаст карточку') : setDraft(toggleIn(chosen, s.id))}><strong>{s.id}</strong><span>{s.description}</span></button>; })}{!found.length && <p className="empty">Ничего не нашлось</p>}</div></>}
    </section>
  </>;
}
