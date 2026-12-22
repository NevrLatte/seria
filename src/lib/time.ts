/** Operacje kalendarzowe w strefie użytkownika (domyślnie Europe/Warsaw), poprawne na granicach zmiany czasu. */
import { TZDate } from "@date-fns/tz";
import { addDays, addMonths, addWeeks, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { DEFAULT_TZ } from "./format";

export function tzDate(d: Date | string | number, tz = DEFAULT_TZ): TZDate {
  return new TZDate(new Date(d).getTime(), tz);
}

/** Początek dnia w strefie (jako instant UTC). */
export function dayStart(d: Date | string | number, tz = DEFAULT_TZ): Date {
  return new Date(startOfDay(tzDate(d, tz)).getTime());
}

/** Poniedziałek 00:00 w strefie. */
export function weekStart(d: Date | string | number, tz = DEFAULT_TZ): Date {
  return new Date(startOfWeek(tzDate(d, tz), { weekStartsOn: 1 }).getTime());
}

export function monthStart(d: Date | string | number, tz = DEFAULT_TZ): Date {
  return new Date(startOfMonth(tzDate(d, tz)).getTime());
}

export function addDaysTz(d: Date, n: number, tz = DEFAULT_TZ): Date {
  return new Date(addDays(tzDate(d, tz), n).getTime());
}

export function addWeeksTz(d: Date, n: number, tz = DEFAULT_TZ): Date {
  return new Date(addWeeks(tzDate(d, tz), n).getTime());
}

export function addMonthsTz(d: Date, n: number, tz = DEFAULT_TZ): Date {
  return new Date(addMonths(tzDate(d, tz), n).getTime());
}

/** Klucz dnia „YYYY-MM-DD” w strefie. */
export function dayKey(d: Date | string | number, tz = DEFAULT_TZ): string {
  const t = tzDate(d, tz);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** Instant początku dnia z klucza „YYYY-MM-DD” w strefie. */
export function fromDayKey(key: string, tz = DEFAULT_TZ): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, 0, 0, 0, tz).getTime());
}

/** Data kalendarzowa (DATE) → obiekt Date o północy UTC (konwencja Prisma dla @db.Date). */
export function dateOnlyUtc(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function dateOnlyKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export type RangeKey = "4t" | "12t" | "6m" | "1r";

/** Ruchomy zakres do dziś: początek zakresu wyrównany do poniedziałku. */
export function rangeStart(range: RangeKey, now = new Date(), tz = DEFAULT_TZ): Date {
  const today = dayStart(now, tz);
  let from: Date;
  switch (range) {
    case "4t":
      from = addWeeksTz(today, -4, tz);
      break;
    case "12t":
      from = addWeeksTz(today, -12, tz);
      break;
    case "6m":
      from = addMonthsTz(today, -6, tz);
      break;
    case "1r":
      from = addMonthsTz(today, -12, tz);
      break;
  }
  return weekStart(addDaysTz(from, 1, tz), tz);
}

export function rangeLabel(range: RangeKey): string {
  return { "4t": "4 tygodnie", "12t": "12 tygodni", "6m": "6 miesięcy", "1r": "rok" }[range];
}

export function weeksInRange(range: RangeKey): number {
  return { "4t": 4, "12t": 12, "6m": 26, "1r": 52 }[range];
}

/** Lista poniedziałków od `from` do tygodnia zawierającego `to`. */
export function mondaysBetween(from: Date, to: Date, tz = DEFAULT_TZ): Date[] {
  const out: Date[] = [];
  let cur = weekStart(from, tz);
  const end = weekStart(to, tz).getTime();
  while (cur.getTime() <= end) {
    out.push(cur);
    cur = addWeeksTz(cur, 1, tz);
  }
  return out;
}
