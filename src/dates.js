const dayMs = 86400000;
export const todayKey = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
export const parseDate = date => new Date(date + 'T00:00:00Z');
export const dateKey = date => date.toISOString().slice(0, 10);
export const addDays = (date, days) => dateKey(new Date(parseDate(date).getTime() + days * dayMs));
export const weekday = date => parseDate(date).getUTCDay();
export const weekStart = date => addDays(date, -((weekday(date) + 6) % 7));
export const monthStart = date => date.slice(0, 7) + '-01';
export function addMonths(date, months) {
  const value = parseDate(monthStart(date));
  value.setUTCMonth(value.getUTCMonth() + months);
  return dateKey(value);
}
export const displayDate = date => String(date || '').replaceAll('-', '/');
export const weekdayLabel = date => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'UTC', weekday: 'long'
}).format(parseDate(date));
export const prettyDate = date => `${displayDate(date)} (${weekdayLabel(date)})`;
export const displayTimestamp = millis => displayDate(new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
}).format(new Date(millis)));
export function recurrenceDates(start, rule) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(parseDate(start).getTime()) || dateKey(parseDate(start)) !== start) {
    throw new Error('시작 날짜를 확인해주세요.');
  }
  if (rule.repeat === 'none') return [start];
  if (!['daily', 'weekly', 'monthly'].includes(rule.repeat) || !['count', 'date'].includes(rule.endMode)) throw new Error('반복 조건을 확인해주세요.');
  const count = rule.endMode === 'count' ? Number(rule.count) : Infinity;
  if (count !== Infinity && (!Number.isInteger(count) || count < 1 || count > 2000)) throw new Error('반복 횟수는 1~2000회로 입력해주세요.');
  if (rule.endMode === 'date' && (!rule.until || rule.until < start)) throw new Error('종료 날짜를 확인해주세요.');
  if (rule.repeat === 'weekly' && (!rule.weekdays.length || !rule.weekdays.every(day => Number.isInteger(day) && day >= 0 && day <= 6))) throw new Error('반복 요일을 선택해주세요.');
  const result = [];
  let date = start;
  while (result.length < count && (rule.endMode !== 'date' || date <= rule.until)) {
    if (rule.repeat === 'daily' ||
        rule.repeat === 'weekly' && rule.weekdays.includes(weekday(date)) ||
        rule.repeat === 'monthly' && date.slice(-2) === start.slice(-2)) result.push(date);
    if (result.length > 2000) throw new Error('한 번에 최대 2000회까지 등록할 수 있습니다.');
    date = addDays(date, 1);
  }
  if (!result.length) throw new Error('선택한 기간에 해당하는 반복 날짜가 없습니다.');
  return result;
}
export function statistics(tasks, from, to) {
  const end = to < todayKey() ? to : todayKey();
  const eligible = tasks.filter(task => !task.cancelled && task.date >= from && task.date <= end);
  const completed = eligible.filter(task => task.done).length;
  return { total: eligible.length, completed, percent: eligible.length ? Math.round(completed / eligible.length * 100) : null };
}
