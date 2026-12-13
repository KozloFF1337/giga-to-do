// Daily breakdown: days without activity are skipped, the rest is split into pages of 25.
// Pages are counted from the end so the newest days stay on page 0 while data refreshes.
export const DAYS_PER_PAGE = 25;

export function dayPages(daily, isActive, fromEnd = 0, size = DAYS_PER_PAGE) {
  const active = daily.filter(isActive);
  const pages = Math.max(1, Math.ceil(active.length / size));
  const page = Math.min(Math.max(0, fromEnd), pages - 1);
  const end = active.length - page * size;
  const days = active.slice(Math.max(0, end - size), end);
  return { days, page, pages, total: active.length, first: Math.max(0, end - size) + 1, last: end };
}

// Bar label: day number, plus the month where it changes (skipped days make bare numbers ambiguous).
export function barLabel(days, i) {
  const d = new Date(days[i].date + 'T00:00:00');
  const prev = i > 0 ? new Date(days[i - 1].date + 'T00:00:00') : null;
  return !prev || prev.getMonth() !== d.getMonth() ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : String(d.getDate());
}
