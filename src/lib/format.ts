/** Formatowanie liczb i dat w konwencji pl-PL. */

export const DEFAULT_TZ = "Europe/Warsaw";

const NBSP = " ";

/** 4 h 33 min */
export function formatHoursMinutes(ms: number): string {
  const total = Math.round(ms / 60000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}${NBSP}min`;
  return `${h}${NBSP}h ${m}${NBSP}min`;
}

const dtf = (opts: Intl.DateTimeFormatOptions, tz = DEFAULT_TZ) =>
  new Intl.DateTimeFormat("pl-PL", { timeZone: tz, ...opts });

/** „Wtorek, 10 listopada” */
export function formatLongDay(d: Date | string, tz = DEFAULT_TZ): string {
  const s = dtf({ weekday: "long", day: "numeric", month: "long" }, tz).format(new Date(d));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Polska odmiana: 1 trening, 2 treningi, 5 treningów */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const POZIOM_LABEL: Record<string, string> = {
  poczatkujacy: "Początkujący",
  sredni: "Średni",
  zaawansowany: "Zaawansowany",
};
