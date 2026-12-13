// Period picker shared by Statistics and Comparison: day/week/month/all around a date,
// or an arbitrary inclusive range of days ("с 1 по 8 декабря").
export const periods = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['all', 'Всё время'], ['range', 'Период']];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function shift(date, period, step) {
  const d = new Date(date + 'T00:00:00');
  if (period === 'day') d.setDate(d.getDate() + step); else if (period === 'week') d.setDate(d.getDate() + 7 * step); else d.setMonth(d.getMonth() + step);
  return iso(d);
}
export function defaultRange() {
  const today = new Date();
  return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
}
export function periodQuery({ period, date, range }) {
  if (period === 'range') return `period=range&from=${range.from}&to=${range.to}`;
  return `period=${period}${date ? '&date=' + date : ''}`;
}

export function PeriodFilter({ period, setPeriod, date, setDate, range, setRange, serverDate }) {
  const validRange = range.from && range.to && range.from <= range.to;
  return <>
    <div className="view-switch">{periods.map(([id, label]) => <button key={id} className={period === id ? 'active' : ''} aria-pressed={period === id} onClick={() => setPeriod(id)}>{label}</button>)}</div>
    {period === 'range' ? <div className="date-nav" role="group" aria-label="Произвольный период">
      <label>с <input type="date" aria-label="Начало периода" value={range.from} max={range.to || undefined} onChange={e => e.target.value && setRange({ ...range, from: e.target.value })} /></label>
      <label>по <input type="date" aria-label="Конец периода" value={range.to} min={range.from || undefined} onChange={e => e.target.value && setRange({ ...range, to: e.target.value })} /></label>
      {!validRange && <span className="muted">Конец периода раньше начала</span>}
    </div>
      : period !== 'all' && <div className="date-nav"><button className="secondary small" aria-label="Назад" onClick={() => setDate(shift(serverDate ?? date, period, -1))}>←</button>
        <input type="date" aria-label="Дата" value={date || serverDate || ''} onChange={e => setDate(e.target.value)} />
        <button className="secondary small" aria-label="Вперёд" onClick={() => setDate(shift(serverDate ?? date, period, 1))}>→</button>{date && <button className="secondary small" onClick={() => setDate('')}>Сегодня</button>}</div>}
  </>;
}

// Pager for the daily breakdown (25 active days per page, newest page first).
export function DayPager({ pages, setFromEnd }) {
  if (pages.total === 0) return <div className="day-pager"><p className="muted">За период не было активности.</p></div>;
  return <div className="day-pager" role="group" aria-label="Страницы по дням">
    <button type="button" className="secondary small" disabled={pages.page >= pages.pages - 1} onClick={() => setFromEnd(pages.page + 1)}>← Раньше</button>
    <span className="muted">Активные дни {pages.first}–{pages.last} из {pages.total}{pages.pages > 1 ? ` · страница ${pages.pages - pages.page} из ${pages.pages}` : ''}</span>
    <button type="button" className="secondary small" disabled={pages.page === 0} onClick={() => setFromEnd(pages.page - 1)}>Позже →</button>
  </div>;
}

// Where PR and token numbers come from (backend Integrations settings); mocks are marked explicitly.
export function sourceNote(name, kind) {
  if (name === 'Mock') return 'МОК — синтетические данные, реальный источник не подключён';
  if (kind === 'pr') return 'со слов агентов (поле bitbucket в submit_result)';
  return 'из финального события Gigacode stream-json';
}
