// Dates calendaires. Un jour est toujours « AAAA-MM-JJ », un mois « AAAA-MM ».
// En base, un jour est stocké à minuit UTC : aucun calcul ne dépend du fuseau.

export type Day = string;
export type Month = string;

const pad = (n: number) => String(n).padStart(2, "0");

/** Le jour d'aujourd'hui, à l'heure de la machine. */
export function today(now = new Date()): Day {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const toDate = (day: Day) => new Date(`${day}T00:00:00.000Z`);
export const toDay = (date: Date | string): Day => new Date(date).toISOString().slice(0, 10);
/** Jour sur place d'un instant en secondes : une séance ouverte à minuit à Paris est encore la veille en UTC, d'une ou deux heures selon la saison. */
export function daysIn(timeZone: string | undefined, seconds: number[]): Day[] {
  let format: Intl.DateTimeFormat;
  try { format = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }); } catch { format = new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }); }
  return seconds.map((s) => format.format(new Date(s * 1000)));
}
export const monthOf = (day: Day): Month => day.slice(0, 7);
export const currentMonth = () => monthOf(today());

export function isValidDay(day: string): boolean {
  if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

export const isValidMonth = (m: string) => /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(m);

export function addDays(day: Day, n: number): Day {
  const d = toDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
}

export function addMonths(month: Month, n: number): Month {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${pad((((i % 12) + 12) % 12) + 1)}`;
}

export function daysInMonth(month: Month): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Ajoute des mois à un jour ; `anchor` est le jour visé (31 janv. → 28 fév. → 31 mars). */
export function addMonthsToDay(day: Day, n: number, anchor = Number(day.slice(8))): Day {
  const month = addMonths(monthOf(day), n);
  return `${month}-${pad(Math.min(anchor, daysInMonth(month)))}`;
}

export const monthStart = (month: Month): Day => `${month}-01`;
export const monthEnd = (month: Month): Day => `${month}-${pad(daysInMonth(month))}`;

export function daysBetween(from: Day, to: Day): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

export function monthsBetween(from: Month, to: Month): number {
  const [y1, m1] = from.split("-").map(Number);
  const [y2, m2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function monthRange(from: Month, to: Month): Month[] {
  const n = monthsBetween(from, to);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addMonths(from, i));
}

/** Repères d'un axe de mois : sur plusieurs années, janvier (écrit « 2026 ») et au besoin juillet ; sinon un mois sur n. Janvier en fait toujours partie. */
export function monthTicks(months: Month[], max = 8): Month[] {
  const january = months.filter((m) => m.endsWith("-01"));
  if (months.length > 13) {
    const half = months.filter((m) => m.endsWith("-01") || m.endsWith("-07"));
    const list = half.length <= max ? half : january, step = Math.ceil(list.length / max);
    return list.filter((_, i) => i % step === 0);
  }
  const step = Math.max(1, Math.ceil(months.length / max)), start = january.length ? months.indexOf(january[0]) % step : 0;
  return months.filter((_, i) => i % step === start);
}

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
const F = {
  short: fmt({ day: "numeric", month: "short" }),
  medium: fmt({ day: "numeric", month: "short", year: "numeric" }),
  long: fmt({ day: "numeric", month: "long", year: "numeric" }),
  weekday: fmt({ weekday: "long", day: "numeric", month: "long" }),
  month: fmt({ month: "long", year: "numeric" }),
  monthName: fmt({ month: "long" }),
  monthShort: fmt({ month: "short" }),
};
/** « 1 déc. » s'écrit « 1er déc. ». */
const first = (s: string) => s.replace(/(^|\s)1(?=\s\p{L})/u, (m) => `${m}er`);
const asDate = (d: Date | string) => (typeof d === "string" && d.length === 10 ? toDate(d) : new Date(d));
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const formatDay = (d: Date | string) => first(F.medium.format(asDate(d)));
export const formatDayShort = (d: Date | string) => first(F.short.format(asDate(d)));
export const formatDayLong = (d: Date | string) => first(F.long.format(asDate(d)));
export const formatMonth = (m: Month) => capitalize(F.month.format(toDate(monthStart(m))));
export const formatMonthName = (m: Month) => F.monthName.format(toDate(monthStart(m)));
export const formatMonthShort = (m: Month) => F.monthShort.format(toDate(monthStart(m)));

/** Sous un axe : l'année prend la place de janvier. */
export const formatMonthTick = (m: Month) => (m.endsWith("-01") ? m.slice(0, 4) : formatMonthShort(m));

/** « Aujourd'hui », « Hier » ou « Mardi 22 décembre ». */
export function formatDayHeading(day: Day, ref = today()): string {
  const diff = daysBetween(day, ref);
  if (diff === 0) return "Aujourd’hui";
  if (diff === 1) return "Hier";
  const label = capitalize(first(F.weekday.format(toDate(day))));
  return day.slice(0, 4) === ref.slice(0, 4) ? label : `${label} ${day.slice(0, 4)}`;
}

/** « Novembre 2026 » si la période est un mois entier, sinon « 3 nov. – 2 déc. 2026 ». */
export function formatPeriod(from: Day, to: Day): string {
  if (monthOf(from) === monthOf(to) && from === monthStart(monthOf(from)) && to === monthEnd(monthOf(to))) {
    return formatMonth(monthOf(from));
  }
  if (from === to) return formatDay(from);
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${formatDayShort(from)} – ${formatDay(to)}`
    : `${formatDay(from)} – ${formatDay(to)}`;
}
