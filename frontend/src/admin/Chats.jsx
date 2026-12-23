import { useState } from 'react';
import { date } from '../api.js';
import { useSection } from '../mock/server.js';
import { Panel } from '../ui.jsx';

export default function Chats({ notify }) {
  const [chats, setChats] = useSection('chats'), [notice, setNotice] = useState(chats.notify), [control, setControl] = useState(chats.control);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const store = (patch, text) => { setChats({ ...chats, ...patch }); notify(`Мок: ${text}`); };
  const noChat = () => notify('Мок: СберЧат не подключён, чат не создавался');
  function add(e) {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), name = f.get('name').trim(), bitbucket = f.get('bitbucket').trim();
    if (chats.reviewers.some(r => r.bitbucket === bitbucket)) return notify('Ревьюер с таким Bitbucket ID уже есть');
    store({ reviewers: [...chats.reviewers, { name, bitbucket, peer: null, since: new Date().toISOString() }] }, 'ревьюер добавлен в список, чат не создавался'); form.reset();
  }
  return <>
    <Panel eyebrow="УВЕДОМЛЕНИЯ В СБЕРЧАТ" title="Статусы задач через Jenkins Bot" mock>
      <p className="muted">Бот шлёт сообщения в указанный чат: завершённая карточка — зелёная отметка, «требуется внимание» (блокер или ручное ревью) — оранжевая. Кнопка в сообщении ведёт на карточку, у завершённой — на PR или статью из результата. Адрес карточки строится из <code>{location.origin}</code>: он должен открываться с того устройства, где читают чат.</p>
      <div className="inline"><label className="check"><input type="checkbox" checked={notice.on} onChange={e => setNotice({ ...notice, on: e.target.checked })} /> Отправлять уведомления</label><label className="field">Peer чата<input value={notice.peer} placeholder="например a1b2c3" onChange={e => setNotice({ ...notice, peer: e.target.value })} /></label>
        <button disabled={same(notice, chats.notify) || notice.on && !notice.peer.trim()} onClick={() => store({ notify: notice }, 'настройка сохранена, сообщения не отправляются')}>Применить</button><button className="secondary" disabled={!chats.notify.peer} onClick={() => notify('Мок: сообщение не отправлялось')}>Отправить тест</button><button className="secondary" onClick={noChat}>Создать групповой чат</button></div>
      <p className="muted">Одна и та же причина повторно не отправляется.</p></Panel>
    <Panel eyebrow="УПРАВЛЕНИЕ ЧЕРЕЗ ЧАТ" title="Чат «Giga-to-do Управление»" mock>
      <p className="muted">Чат проверяется с заданным интервалом: новые сообщения подхватываются как указания агенту (создать задачу, спросить статусы), ответы уходят через Jenkins Bot. Позиция чтения запоминается, в том числе при выключении.</p>
      <div className="inline"><label className="check"><input type="checkbox" checked={control.on} onChange={e => setControl({ ...control, on: e.target.checked })} /> Слушать чат «Giga-to-do Управление»</label><label className="field">Peer чата<input value={control.peer} placeholder="например a1b2c3" onChange={e => setControl({ ...control, peer: e.target.value })} /></label><label className="field">Интервал проверки, минут<input type="number" min="1" max="1440" value={control.minutes} onChange={e => setControl({ ...control, minutes: Number(e.target.value) })} /></label>
        <button disabled={same(control, chats.control) || control.on && !control.peer.trim() || !(control.minutes >= 1)} onClick={() => store({ control }, 'настройка сохранена, чат не читается')}>Применить</button><button className="secondary" onClick={noChat}>Создать групповой чат</button></div>
      <p className="muted">Проверка чата каждые {chats.control.minutes} минут.</p></Panel>
    <Panel eyebrow="ЧАТЫ РЕВЬЮЕРОВ" title="Чат «Giga-to-do Апрувы»" mock>
      <p className="muted">Чат создаётся один раз на ревьюера: Jenkins Bot и ревьюер. После настройки агент выходит из чата, администратором становится ревьюер. Рассылка «жду апрува» и «замечания устранены» идёт по этому списку.</p>
      <ul className="reviewers">{chats.reviewers.map(r => <li key={r.bitbucket}><span><strong>{r.name}</strong> ID {r.bitbucket} · {r.peer ? `peer ${r.peer}` : 'чат не создан'} · с {date(r.since)}</span><button className="secondary small" onClick={() => store({ reviewers: chats.reviewers.filter(x => x !== r) }, 'ревьюер убран из списка')}>Убрать</button></li>)}</ul>
      <form className="inline" onSubmit={add}><label className="field">Полное имя<input name="name" required /></label><label className="field">Bitbucket ID<input name="bitbucket" required /></label><button>Добавить и создать чат</button></form>
      <p className="muted">Зарегистрировано ревьюеров: {chats.reviewers.length}.</p></Panel>
  </>;
}
