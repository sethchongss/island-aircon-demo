const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function parseISO(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}
export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}
export function addMonths(iso: string, n: number): string {
  const d = parseISO(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toISO(d);
}
export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / 86400000);
}
export function weekday(iso: string): number {
  return parseISO(iso).getUTCDay();
}
export function startOfWeek(iso: string): string {
  const wd = weekday(iso); // Monday start
  return addDays(iso, wd === 0 ? -6 : 1 - wd);
}
/** "8 Dec 2026" */
export function fmtDate(iso?: string): string {
  if (!iso) return "";
  const d = parseISO(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "Tue 8 Dec 2026" */
export function fmtDay(iso: string): string {
  return `${DAYS[weekday(iso)]} ${fmtDate(iso)}`;
}
/** "Tue 8 Dec" */
export function fmtDayShort(iso: string): string {
  const d = parseISO(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export function dayName(iso: string): string {
  return DAYS[weekday(iso)];
}
export function toMins(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
export function fromMins(m: number): string {
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export function endTime(start: string, durationMins: number): string {
  return fromMins(toMins(start) + durationMins);
}
export function realTodaySG(): string {
  // Today's date in Singapore (UTC+8)
  return toISO(new Date(Date.now() + 8 * 3600 * 1000));
}
export function nowISO(): string {
  return new Date().toISOString();
}
export function money(n: number): string {
  return `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;
}
