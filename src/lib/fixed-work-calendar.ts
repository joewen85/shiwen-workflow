// Recurring tasks follow the Asia/Shanghai business date.
export function fixedWorkCalendar(input: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(input);
  const get = (type: string) => parts.find(part => part.type === type)?.value || '';
  return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')), weekday: get('weekday') };
}
export function fixedWorkDateKey(input: Date = new Date()) {
  const date = fixedWorkCalendar(input);
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}
export function isDailyFixedWork(work: { frequency?: unknown }) { return work.frequency === '每日'; }
export function isMonthlyFixedWork(work: { frequency?: unknown }) { return work.frequency === '每月'; }
export function validMonthDay(value: unknown) { return /^(?:[1-9]|[12][0-9]|3[01])号$/.test(String(value || '')); }
export function fixedWorkOccurrenceDate(work: { frequency?: unknown; reminder_date?: string; day?: string }, input: Date = new Date()) {
  const date = fixedWorkCalendar(input), reminder = work.reminder_date || work.day || '';
  if (isDailyFixedWork(work)) return fixedWorkDateKey(input);
  if (isMonthlyFixedWork(work)) {
    if (!validMonthDay(reminder)) return '';
    const lastDay = new Date(Date.UTC(date.year, date.month, 0)).getUTCDate();
    const occurrenceDay = Math.min(parseInt(reminder, 10), lastDay);
    return `${date.year}-${String(date.month).padStart(2, '0')}-${String(occurrenceDay).padStart(2, '0')}`;
  }
  const weekdayIndexes: Record<string, number> = {
    星期一: 1, 星期二: 2, 星期三: 3, 星期四: 4, 星期五: 5, 星期六: 6, 星期日: 7,
  };
  const targetIndex = weekdayIndexes[reminder];
  if (!targetIndex) return '';
  const current = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const currentIndex = ((current.getUTCDay() + 6) % 7) + 1;
  current.setUTCDate(current.getUTCDate() + targetIndex - currentIndex);
  return current.toISOString().slice(0, 10);
}
export function isFixedWorkDue(work: { frequency?: unknown; reminder_date?: string; day?: string }, input: Date = new Date()) {
  return fixedWorkOccurrenceDate(work, input) === fixedWorkDateKey(input);
}
