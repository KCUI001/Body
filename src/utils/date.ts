export function today(d = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const localDate = (date: string) => new Date(date + 'T12:00:00');
export function addDays(date: string, n: number) {
  const d = localDate(date);
  d.setDate(d.getDate() + n);
  return today(d);
}
export function weekOf(date: string) {
  const offset = (localDate(date).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - offset));
}
export const dateLabel = (date: string) => {
  const d = localDate(date);
  return `${d.getMonth() + 1}月${d.getDate()}日  星期${'日一二三四五六'[d.getDay()]}`;
};
