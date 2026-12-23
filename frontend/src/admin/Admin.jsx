import { useState } from 'react';
import { Icon } from '../ui.jsx';
import Agents from './Agents.jsx';
import Chats from './Chats.jsx';
import General from './General.jsx';
import Skills from './Skills.jsx';

const SECTIONS = [['agents', 'Агенты'], ['chats', 'Чаты'], ['skills', 'Скиллы']];
export default function Admin({ boards, runtime, saved, notify }) {
  const [section, setSection] = useState('agents'), [tab, setTab] = useState('competencies');
  return <div className="admin">
    <nav className="admin-nav" aria-label="Разделы администрирования">{SECTIONS.map(([id, label]) => <button key={id} className={section === id ? 'active' : ''} aria-pressed={section === id} onClick={() => setSection(id)}><Icon name={id} />{label}</button>)}</nav>
    <div className="admin-body">
      {section === 'agents' && <><div className="admin-tabs">{[['competencies', 'Компетенции'], ['general', 'Общие инструкции']].map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
        {tab === 'general' ? <General notify={notify} /> : <Agents boards={boards} runtime={runtime} saved={saved} notify={notify} />}</>}
      {section === 'chats' && <Chats notify={notify} />}
      {section === 'skills' && <Skills notify={notify} />}
    </div>
  </div>;
}
