import { useEffect, useState } from 'react';
import { api } from './api.js';
import { DayPager, PeriodFilter, defaultRange, periodQuery, sourceNote } from './PeriodFilter.jsx';
import { barLabel, dayPages } from './day-pages.js';

const activeDay = d => d.models.some(m => m.tasks || m.accepted || m.errors || m.failures);
import { COMPARE_METRICS, bestIndex, modelColors, modelCycle } from './compare-model.js';

const n = value => value == null ? '—' : value.toLocaleString('ru-RU');
const pct = value => value == null ? '—' : `${value.toLocaleString('ru-RU')}%`;
const dec = value => value == null ? '—' : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const dur = seconds => seconds == null ? '—' : seconds < 60 ? `${Math.round(seconds)} с` : seconds < 3600 ? `${Math.round(seconds / 60)} мин` : `${(seconds / 3600).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ч`;
const format = { n, pct, dec, dur };
const dayLabel = iso => new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const modelName = m => m || 'по умолчанию Gigacode';

function Swatch({ color }) { return <i className="model-swatch" style={{ background: color }} aria-hidden="true" />; }

function Verdict({ verdict, days }) {
  if (!verdict) return null;
  if (verdict.kind === 'few') return <div className="notice compare-verdict">Пока данных мало для вывода. Нужно не меньше {verdict.minSample} задач с вердиктом у каждой модели{verdict.leaderN != null ? ` — сейчас ${verdict.leaderN} и ${verdict.otherN}` : ''}. Цифры ниже уже можно смотреть, но разница может быть случайной.</div>;
  if (verdict.kind === 'same') return <div className="notice compare-verdict">Разница в пределах случайности: {verdict.leader} {pct(verdict.leaderPercent)} и {verdict.other} {pct(verdict.otherPercent)} задач с первого раза ({verdict.leaderN} и {verdict.otherN} задач). Модели работают примерно одинаково.</div>;
  return <div className="notice compare-verdict good" role="status">✓ {verdict.leader} лучше: {pct(verdict.leaderPercent)} задач принято с первого раза против {pct(verdict.otherPercent)} у {verdict.other} ({verdict.leaderN} и {verdict.otherN} задач за {days} дн.). Разница устойчивая. Переключать модель доски решает человек.</div>;
}

function DailyGroups({ daily, names, colors, field, label }) {
  if (!names.length || !daily.length) return null;
  const max = Math.max(1, ...daily.flatMap(d => d.models.map(m => m[field])));
  return <figure className="daily-bars compare-bars" aria-label={`${label} по дням`}><figcaption>{label} по дням</figcaption>
    <div className="bars">{daily.map((d, i) => <div key={d.date} className="bar-slot">
      <div className="bar-group">{d.models.map(m => <div key={m.model} className="bar" title={`${dayLabel(d.date)} · ${modelName(m.model)}: ${n(m[field])}`}
        style={{ height: `${m[field] ? Math.max(2, 100 * m[field] / max) : 0}%`, background: colors[m.model] }} />)}</div>
      <small>{barLabel(daily, i)}</small></div>)}</div></figure>;
}

export default function Comparison({ boards }) {
  const [board, setBoard] = useState(''), [period, setPeriod] = useState('week'), [date, setDate] = useState(''), [range, setRange] = useState(defaultRange), [withoutPr, setWithoutPr] = useState(true);
  const [data, setData] = useState(null), [error, setError] = useState(''), [fromEnd, setFromEnd] = useState(0);
  useEffect(() => setFromEnd(0), [board, period, date, range, withoutPr]);
  useEffect(() => {
    const controller = new AbortController();
    if (period === 'range' && !(range.from && range.to && range.from <= range.to)) return () => controller.abort();
    const load = () => api(`compare?${periodQuery({ period, date, range })}&board=${encodeURIComponent(board)}&withoutPr=${withoutPr}`, 'GET', undefined, controller.signal)
      .then(d => { setData(d); setError(''); }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    load(); const timer = setInterval(load, 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [board, period, date, range, withoutPr]);
  const names = data?.models?.map(m => m.model) ?? [];
  const pages = dayPages(data?.daily ?? [], activeDay, fromEnd);
  const colors = modelColors(names);
  const cycle = data?.config ? modelCycle(data.config) : [];
  return <section className="stats-page compare-page">
    <div className="board-heading"><div><p className="eyebrow">A/B МОДЕЛЕЙ</p><h1>Сравнительный анализ</h1>
      <p className="muted">Только задачи, взятые в сравнение: у каждой одна модель на исполнителя, ответы и критика. Задачи, начатые до включения, не учитываются. Время — {data?.timeZone ?? 'Europe/Moscow'}.</p></div></div>
    <div className="stats-filters" role="group" aria-label="Фильтры сравнения">
      <label>Доска <select value={data?.board ?? board} onChange={e => setBoard(e.target.value)} disabled={!data?.boards?.length}>
        {(data?.boards ?? []).map(b => <option key={b.id} value={b.id}>{b.name}{b.enabled ? '' : ' (выключено)'}</option>)}</select></label>
      <PeriodFilter period={period} setPeriod={setPeriod} date={date} setDate={setDate} range={range} setRange={setRange} serverDate={data?.date} />
      <label className="check" title="Задача с PR — та, по которой хотя бы один запуск создал PR"><input type="checkbox" checked={withoutPr} onChange={e => setWithoutPr(e.target.checked)} /> Учитывать задачи без PR</label>
    </div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {!data ? <div className="empty">Загрузка сравнения…</div> : !data.board ? <div className="empty"><span className="empty-symbol">⚖</span>Сравнение ещё не включали. Откройте настройки доски → «Сравнение моделей», выберите модели и доли.</div> : <>
      <section className="stats-card compare-config"><div className="section-heading"><div><p className="eyebrow">{data.name}</p>
        <h2>{data.enabled ? 'Сравнение идёт' : 'Сравнение выключено — показана история'}</h2>
        <p className="muted">Включено впервые {data.since ? new Date(data.since).toLocaleDateString('ru-RU') : '—'}. Основная модель доски: {modelName(data.baseModel)}. Период: {dayLabel(data.fromDate)} — {dayLabel(data.toDate)} ({data.days} дн.).</p></div></div>
        {data.config.length > 0 && <div className="compare-legend">{data.config.map(m => <span key={m.model} className="legend-item"><Swatch color={colors[m.model]} /><strong>{m.model}</strong> доля {m.weight}</span>)}
          <span className="muted">Порядок задач: {cycle.join(' → ')} → …</span></div>}
      </section>
      <Verdict verdict={data.verdict} days={data.days} />
      {!data.models.length ? <div className="empty">За выбранный период задач в сравнении нет.</div> : <>
        <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ПОКАЗАТЕЛИ</p><h2>Модели рядом</h2></div></div>
          <div className="table-wrap"><table className="compare-table"><thead><tr><th>Показатель</th>{data.models.map(m => <th key={m.model}><span className="legend-item"><Swatch color={colors[m.model]} />{modelName(m.model)}{!m.configured && <small> (вне текущей настройки)</small>}</span></th>)}</tr></thead>
            <tbody>{COMPARE_METRICS.map(([key, label, kind, better]) => {
              const best = bestIndex(data.models, key, better);
              return <tr key={key}><td>{label}</td>{data.models.map((m, i) => <td key={m.model} className={i === best ? 'best' : ''}>{format[kind](m[key])}{i === best && <span className="best-mark" title="Лучшее значение"> ★</span>}</td>)}</tr>;
            })}</tbody></table></div>
          <p className="roster-note">★ — лучшее значение строки; ставится только у долей и средних, потому что у моделей разное число задач. «С первого раза» — доля задач с вердиктом, принятых без возвратов (задачи на доработке считаются неудачей). Сбои инфраструктуры (перезапуск, авторизация, git, сеть) не говорят о качестве модели и в лучшее не входят. Время до Done — от первого запуска задачи до принятия. PR: {sourceNote(data.sources?.pullRequests, 'pr')}. Токены: {sourceNote(data.sources?.tokens, 'tokens')}.</p>
        </section>
        <section className="stats-card"><div className="section-heading"><div><p className="eyebrow">ПО ДНЯМ</p><h2>Динамика</h2></div>
          <div className="compare-legend">{names.map(name => <span key={name} className="legend-item"><Swatch color={colors[name]} />{modelName(name)}</span>)}</div></div>
          <DayPager pages={pages} setFromEnd={setFromEnd} />
          {pages.total > 0 && <div className="bars-row"><DailyGroups daily={pages.days} names={names} colors={colors} field="tasks" label="Задачи" /><DailyGroups daily={pages.days} names={names} colors={colors} field="firstTry" label="Принято с первого раза" /></div>}
          <div className="table-wrap"><table><thead><tr><th>День</th>{names.map(name => <th key={name}><span className="legend-item"><Swatch color={colors[name]} />{modelName(name)}</span><small className="th-note">задачи · с 1-го раза · возвраты · сбои</small></th>)}</tr></thead>
            <tbody>{pages.days.map(d => <tr key={d.date}><td>{dayLabel(d.date)}</td>
              {d.models.map(m => <td key={m.model}>{m.tasks} · {m.firstTry} · {m.errors} · {m.failures}</td>)}</tr>)}</tbody></table></div>
        </section>
      </>}
    </>}
  </section>;
}
