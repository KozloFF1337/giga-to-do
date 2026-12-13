import { useEffect, useState } from 'react';
import { api } from './api.js';
import { roles } from './office-model.js';
import { StaffAvatar } from './StaffAvatar.jsx';
import { DayPager, PeriodFilter, defaultRange, periodQuery, sourceNote } from './PeriodFilter.jsx';
import { barLabel, dayPages } from './day-pages.js';

const activeDay = d => d.runs || d.errors || d.failures;


const n = value => (value ?? 0).toLocaleString('ru-RU');
const avg = (value, days) => { const v = days ? value / days : 0; return v.toLocaleString('ru-RU', { maximumFractionDigits: v >= 100 ? 0 : 1 }); };
const pct = value => value == null ? '—' : `${value.toLocaleString('ru-RU')}%`;
const dur = seconds => !seconds ? '—' : seconds < 60 ? `${Math.round(seconds)} с` : seconds < 3600 ? `${Math.round(seconds / 60)} мин` : `${(seconds / 3600).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ч`;
const dayLabel = iso => new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

function Tile({ label, value, note, tone }) {
  return <div className={`stat-tile ${tone || ''}`}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}
function DailyBars({ daily, field, label }) {
  const max = Math.max(1, ...daily.map(d => d[field]));
  return <figure className="daily-bars" aria-label={label}><figcaption>{label} по дням</figcaption>
    <div className="bars">{daily.map((d, i) => <div key={d.date} className="bar-slot" title={`${dayLabel(d.date)}: ${n(d[field])}`}>
      <div className="bar" style={{ height: `${d[field] ? Math.max(2, 100 * d[field] / max) : 0}%` }} /><small>{barLabel(daily, i)}</small></div>)}</div></figure>;
}
function Person({ e, boards, size = 26 }) {
  return <span className="person"><StaffAvatar gender={e.gender} look={e.look} size={size} title={e.name} /><span><strong>{e.name}</strong><small>{boards.find(b => b.id === e.homeBoardId)?.name ?? e.homeBoardId}</small></span></span>;
}

export default function Statistics({ boards }) {
  const [period, setPeriod] = useState('week'), [date, setDate] = useState(''), [range, setRange] = useState(defaultRange), [board, setBoard] = useState('all'), [withoutPr, setWithoutPr] = useState(true);
  const [data, setData] = useState(null), [error, setError] = useState(''), [fromEnd, setFromEnd] = useState(0);
  useEffect(() => setFromEnd(0), [period, date, range, board, withoutPr]);
  useEffect(() => {
    const controller = new AbortController();
    if (period === 'range' && !(range.from && range.to && range.from <= range.to)) return () => controller.abort();
    const load = () => api(`stats?${periodQuery({ period, date, range })}&board=${encodeURIComponent(board)}&withoutPr=${withoutPr}`, 'GET', undefined, controller.signal)
      .then(d => { setData(d); setError(''); }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    load(); const timer = setInterval(load, 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [period, date, range, board, withoutPr]);
  const pages = dayPages(data?.daily ?? [], activeDay, fromEnd);
  const t = data?.totals, days = t ? (period === 'all' ? t.days : t.elapsedDays) : 1;
  const boardName = id => boards.find(b => b.id === id)?.name ?? id;
  return <section className="stats-page">
    <div className="board-heading"><div><p className="eyebrow">СТАТИСТИКА АГЕНТОВ</p><h1>Статистика</h1>
      <p className="muted">История копится с {data?.historyStartsAt ? new Date(data.historyStartsAt).toLocaleDateString('ru-RU') : 'первого запуска после обновления'} и хранится бессрочно. Время — {data?.timeZone ?? 'Europe/Moscow'}. Токены бесплатные и в рейтинге не учитываются.</p></div></div>
    <div className="stats-filters" role="group" aria-label="Фильтры статистики">
      <PeriodFilter period={period} setPeriod={setPeriod} date={date} setDate={setDate} range={range} setRange={setRange} serverDate={data?.date} />
      <label>Доска <select value={board} onChange={e => setBoard(e.target.value)}><option value="all">Все доски</option>{boards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label className="check" title="Задача с PR — та, по которой хотя бы один запуск создал PR"><input type="checkbox" checked={withoutPr} onChange={e => setWithoutPr(e.target.checked)} /> Учитывать задачи без PR</label>
    </div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {!data ? <div className="empty">Загрузка статистики…</div> : <>
      <div className="stat-tiles">
        <Tile label="Запуски" value={n(t.runs)} note={`в среднем ${avg(t.runs, days)} в день · ${dur(t.averageRunSeconds)} на запуск`} />
        <Tile label="Сбои" value={n(t.failures)} note={`${pct(t.failurePercent)} запусков · отменено ${n(t.cancelled)}`} tone={t.failures ? 'bad' : ''} />
        <Tile label="Ошибки" value={n(t.errors)} note="возвраты на доработку (критик или человек)" tone={t.errors ? 'warn' : ''} />
        <Tile label="С первого раза" value={pct(t.firstTryPercent)} note={`${n(t.firstTry)} из ${n(t.accepted)} принятых задач`} tone="good" />
        <Tile label="Токены" value={n(t.tokens.total)} note={`в среднем ${avg(t.tokens.total, days)} в день · ${n(t.tokensPerSession)} на сессию`} />
        <Tile label="Bitbucket PR" value={n(t.pullRequests)} note={`комментарии ${n(t.prComments)} · задачи ${n(t.prTasks)} · ${avg(t.pullRequests, days)} PR в день`} />
      </div>

      <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ПО ДНЯМ</p><h2>Динамика</h2></div></div>
        <DayPager pages={pages} setFromEnd={setFromEnd} />
        {pages.total > 0 && <div className="bars-row"><DailyBars daily={pages.days} field="tokens" label="Токены" /><DailyBars daily={pages.days} field="runs" label="Запуски" /></div>}
        <div className="table-wrap"><table><thead><tr><th>День</th><th>Запуски</th><th>Сбои</th><th>Ошибки</th><th>Токены</th><th>PR</th><th>Комментарии PR</th><th>Задачи PR</th></tr></thead>
          <tbody>{pages.days.map(d => <tr key={d.date}><td>{dayLabel(d.date)}</td><td>{n(d.runs)}</td><td>{n(d.failures)}</td><td>{n(d.errors)}</td><td>{n(d.tokens)}</td><td>{n(d.pullRequests)}</td><td>{n(d.prComments)}</td><td>{n(d.prTasks)}</td></tr>)}</tbody>
          <tfoot><tr><th>Итого</th><th>{n(t.runs)}</th><th>{n(t.failures)}</th><th>{n(t.errors)}</th><th>{n(t.tokens.total)}</th><th>{n(t.pullRequests)}</th><th>{n(t.prComments)}</th><th>{n(t.prTasks)}</th></tr>
            <tr><th>Среднее в день</th><th>{avg(t.runs, days)}</th><th>{avg(t.failures, days)}</th><th>{avg(t.errors, days)}</th><th>{avg(t.tokens.total, days)}</th><th>{avg(t.pullRequests, days)}</th><th>{avg(t.prComments, days)}</th><th>{avg(t.prTasks, days)}</th></tr></tfoot></table></div>
        <p className="roster-note">Bitbucket: {sourceNote(data.sources?.pullRequests, 'pr')}. Дни без активности не показываются, по 25 активных дней на страницу. «Итого» и «Среднее» — за весь период; среднее считается по прошедшим дням периода с начала истории ({days}).</p>
      </section>

      <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">НОМИНАЦИЯ · {data.employeeOfMonth[0]?.month}</p><h2>Сотрудник месяца</h2></div></div>
        <div className="eom-grid">{data.employeeOfMonth.map(b => <article key={b.boardId} className="eom">
          <small>{b.name}</small>
          {b.winner ? <><div className="eom-winner"><StaffAvatar gender={b.winner.gender} look={b.winner.look} size={40} title={b.winner.name} /><div><strong>🏆 {b.winner.name}</strong><span>{n(b.winner.score)} очков · {b.winner.tasks} задач</span></div></div>
            <p>С первого раза {b.winner.acceptedFirstTry}, после доработки {b.winner.acceptedAfterRework}, возвратов {b.winner.reworks}, сбоев {b.winner.failures}, ревью {b.winner.reviewsDone}, PR {b.winner.pullRequests}</p>
            {b.runnersUp.length > 0 && <p className="muted">Далее: {b.runnersUp.map(r => `${r.name} (${r.score})`).join(', ')}</p>}</>
            : <p className="muted">Пока нет кандидата: нужно не меньше 3 задач за месяц на этой доске.</p>}
        </article>)}</div>
        <p className="roster-note">Очки за календарный месяц по задачам доски: +10 принято с первого раза, +6 после доработки, −3 за возврат, −5 за сбой, +2 за проведённое ревью, +1 за PR. При равенстве выше тот, у кого меньше среднее время задачи. Токены не учитываются.</p>
      </section>

      <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ОБЩИЙ ПУЛ</p><h2>Сотрудники</h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>Сотрудник</th><th>Очки</th><th>Запуски (исп./крит.)</th><th>С 1-го раза</th><th>После доработки</th><th>Возвраты</th><th>Сбои</th><th>Ревью</th><th>PR / комм. / задачи</th><th>Ср. задача</th><th>На других досках</th><th>Токены</th></tr></thead>
          <tbody>{data.employees.map(e => <tr key={e.id}><td><Person e={e} boards={boards} /></td><td><strong>{n(e.score)}</strong></td><td>{e.executorRuns} / {e.criticRuns}</td><td>{e.acceptedFirstTry}</td><td>{e.acceptedAfterRework}</td><td>{e.reworks}</td><td>{e.failures}</td><td>{e.reviewsDone}</td><td>{e.pullRequests} / {e.prComments} / {e.prTasks}</td><td>{dur(e.averageTaskSeconds)}</td><td>{e.otherBoardRuns}</td><td>{n(e.tokens)}</td></tr>)}</tbody></table></div>
      </section>

      <div className="stats-split">
        <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">НАДЁЖНОСТЬ</p><h2>Сбои по моделям</h2></div></div>
          <div className="table-wrap"><table><thead><tr><th>Модель</th><th>Запуски</th><th>Сбои</th><th>% сбоев</th><th>Токены</th></tr></thead>
            <tbody>{data.byModel.map(m => <tr key={m.model}><td>{m.model || 'по умолчанию Gigacode'}</td><td>{n(m.runs)}</td><td>{n(m.failures)}</td><td>{pct(m.failurePercent)}</td><td>{n(m.tokens)}</td></tr>)}
              {!data.byModel.length && <tr><td colSpan="5" className="muted">Нет запусков за период</td></tr>}</tbody></table></div>
          <p className="roster-note">Модель берётся из настроек доски в момент запуска (поле Model).</p></section>
        <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">КОМАНДЫ</p><h2>По доскам</h2></div></div>
          <div className="table-wrap"><table><thead><tr><th>Доска</th><th>Запуски</th><th>Сбои</th><th>Ошибки</th><th>Принято</th><th>Токены</th><th>PR</th></tr></thead>
            <tbody>{data.byBoard.filter(b => board === 'all' || b.boardId === board).map(b => <tr key={b.boardId}><td>{b.name}</td><td>{n(b.runs)}</td><td>{n(b.failures)}</td><td>{n(b.errors)}</td><td>{n(b.accepted)}</td><td>{n(b.tokens)}</td><td>{n(b.pullRequests)}</td></tr>)}</tbody>
            {board === 'all' && <tfoot><tr><th>Всего</th><th>{n(t.runs)}</th><th>{n(t.failures)}</th><th>{n(t.errors)}</th><th>{n(t.accepted)}</th><th>{n(t.tokens.total)}</th><th>{n(t.pullRequests)}</th></tr></tfoot>}</table></div></section>
      </div>

      <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ТОКЕНЫ</p><h2>По сессиям <span className="count">{t.sessions}</span></h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>Сессия</th><th>Сотрудник</th><th>Роль</th><th>Доска</th><th>Запуски</th><th>Входящие</th><th>Исходящие</th><th>Кеш</th><th>Всего</th></tr></thead>
          <tbody>{data.sessions.map(s => <tr key={s.sessionId}><td><code>{s.sessionId.slice(0, 18)}</code></td><td>{s.employee ?? '—'}</td><td>{roles[s.role] ?? s.role}</td><td>{boardName(s.boardId)}</td><td>{s.runs}</td><td>{n(s.input)}</td><td>{n(s.output)}</td><td>{n(s.cached)}</td><td><strong>{n(s.total)}</strong></td></tr>)}
            {!data.sessions.length && <tr><td colSpan="9" className="muted">Нет сессий за период</td></tr>}</tbody></table></div>
        <p className="roster-note">Входящие {n(t.tokens.input)} · исходящие {n(t.tokens.output)} · кеш {n(t.tokens.cached)}. Показаны 30 самых затратных сессий. Токены: {sourceNote(data.sources?.tokens, 'tokens')}.</p>
      </section>

      <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ЗАБАВНЫЕ ФАКТЫ</p><h2>А ещё…</h2></div></div>
        <div className="fun-grid">
          <div><span>⏰ Самый загруженный час</span><strong>{data.fun.busiestHour == null ? '—' : `${data.fun.busiestHour}:00–${data.fun.busiestHour + 1}:00`}</strong></div>
          <div><span>🐢 Самая долгая задача</span><strong>{data.fun.longestTask ? `${dur(data.fun.longestTask.seconds)}${data.fun.longestTask.employee ? ' · ' + data.fun.longestTask.employee : ''}` : '—'}</strong></div>
          <div><span>🔥 Лучшая серия без ошибок</span><strong>{data.fun.bestStreak ? `${data.fun.bestStreak.employee}: ${data.fun.bestStreak.best} подряд` : '—'}</strong></div>
          <div><span>🦉 Сова (запуски 0:00–6:00)</span><strong>{data.fun.nightOwl ? `${data.fun.nightOwl.employee}: ${data.fun.nightOwl.runs}` : '—'}</strong></div>
          <div><span>🤝 Больше всех помог другим доскам</span><strong>{data.fun.helper ? `${data.fun.helper.employee}: ${data.fun.helper.runs}` : '—'}</strong></div>
          <div><span>👤 Запуски без имени</span><strong>{n(data.fun.unnamedRuns)}</strong></div>
        </div></section>
    </>}
  </section>;
}
