/** Formatowanie liczb i dat w konwencji pl-PL. */

export const DEFAULT_TZ = "Europe/Warsaw";

const nf = (min: number, max: number) =>
  new Intl.NumberFormat("pl-PL", {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
    useGrouping: true,
  });

const NBSP = " ";

/** 92.5 → „92,5”, 100 → „100”, 7960 → „7 960” */
export function formatNumber(n: number, maxFraction = 2): string {
  // pl-PL nie grupuje liczb 4-cyfrowych – wymuszamy spację dla czytelności (7 960 kg, jak w makietach)
  const s = nf(0, maxFraction).format(n);
  if (Math.abs(n) >= 1000 && Math.abs(n) < 10000 && !/\s/.test(s)) {
    const [int, frac] = s.split(",");
    const neg = int.startsWith("-");
    const digits = neg ? int.slice(1) : int;
    const grouped = digits.slice(0, digits.length - 3) + NBSP + digits.slice(-3);
    return (neg ? "-" : "") + grouped + (frac ? "," + frac : "");
  }
  return s.replace(/ /g, NBSP);
}

export function formatKg(n: number | null | undefined, maxFraction = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${formatNumber(n, maxFraction)}${NBSP}kg`;
}

/** Ciężar w trybie „para”: 40 → „2 × 20 kg”. */
export function formatLoad(total: number | null | undefined, tryb: string): string {
  if (total === null || total === undefined) return tryb === "masa_ciala" ? "masa ciała" : "—";
  if (tryb === "para") return `2${NBSP}×${NBSP}${formatKg(total / 2)}`;
  if (tryb === "masa_ciala") return total > 0 ? `+${formatKg(total)}` : "masa ciała";
  return formatKg(total);
}

/** Objętość: < 1000 kg w kg, powyżej w tonach z 1 miejscem po przecinku. */
export function formatVolume(kg: number | null | undefined, preferTons = false): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return "—";
  if (preferTons && kg >= 1000) return `${nf(1, 1).format(kg / 1000)}${NBSP}t`;
  return `${formatNumber(Math.round(kg), 0)}${NBSP}kg`;
}

export function formatTons(kg: number): string {
  if (kg < 1000) return `${formatNumber(Math.round(kg), 0)}${NBSP}kg`;
  return `${nf(1, 1).format(kg / 1000)}${NBSP}t`;
}

export function formatDurationMin(ms: number): string {
  return `${Math.round(ms / 60000)}${NBSP}min`;
}

/** 4 h 33 min */
export function formatHoursMinutes(ms: number): string {
  const total = Math.round(ms / 60000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}${NBSP}min`;
  return `${h}${NBSP}h ${m}${NBSP}min`;
}

/** 00:38:12 */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((v) => String(v).padStart(2, "0")).join(":");
}

/** 1:24 */
export function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** „1:30” lub „90” → sekundy */
export function parseMmSs(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(\d+):([0-5]?\d)$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Parsuje liczbę wpisaną z przecinkiem lub kropką. Zwraca null dla pustej/niepoprawnej. */
export function parseDecimal(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = v.trim().replace(/\s/g, "").replace(",", ".");
  if (!t) return null;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatSeconds(s: number | null | undefined): string {
  if (s === null || s === undefined) return "—";
  if (s < 60) return `${s}${NBSP}s`;
  if (s % 60 === 0) return `${s / 60}${NBSP}min`;
  return formatMmSs(s);
}

const dtf = (opts: Intl.DateTimeFormatOptions, tz = DEFAULT_TZ) =>
  new Intl.DateTimeFormat("pl-PL", { timeZone: tz, ...opts });

/** „Wtorek, 10 listopada” */
export function formatLongDay(d: Date | string, tz = DEFAULT_TZ): string {
  const s = dtf({ weekday: "long", day: "numeric", month: "long" }, tz).format(new Date(d));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** „pon. 9 lis” */
export function formatShortDay(d: Date | string, tz = DEFAULT_TZ): string {
  const date = new Date(d);
  const wd = dtf({ weekday: "short" }, tz).format(date);
  const dm = dtf({ day: "numeric", month: "short" }, tz).format(date);
  return `${wd} ${dm}`.replace(/\.$/, "");
}

/** „9 lis” */
export function formatDayMonth(d: Date | string, tz = DEFAULT_TZ): string {
  return dtf({ day: "numeric", month: "short" }, tz).format(new Date(d)).replace(/\.$/, "");
}

/** „6 listopada” */
export function formatDayMonthLong(d: Date | string, tz = DEFAULT_TZ): string {
  return dtf({ day: "numeric", month: "long" }, tz).format(new Date(d));
}

/** „Poniedziałek, 9 listopada 2026 · 17:42” */
export function formatFullDateTime(d: Date | string, tz = DEFAULT_TZ): string {
  const date = new Date(d);
  const s = dtf({ weekday: "long", day: "numeric", month: "long", year: "numeric" }, tz).format(date);
  const t = dtf({ hour: "2-digit", minute: "2-digit" }, tz).format(date);
  return `${s.charAt(0).toUpperCase() + s.slice(1)} · ${t}`;
}

export function formatTime(d: Date | string, tz = DEFAULT_TZ): string {
  return dtf({ hour: "2-digit", minute: "2-digit" }, tz).format(new Date(d));
}

/** „3 cze 2026” */
export function formatDate(d: Date | string, tz = DEFAULT_TZ): string {
  return dtf({ day: "numeric", month: "short", year: "numeric" }, tz).format(new Date(d));
}

export function formatMonthYear(d: Date | string, tz = DEFAULT_TZ): string {
  const s = dtf({ month: "long", year: "numeric" }, tz).format(new Date(d));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Miesiąc w miejscowniku (w listopadzie) */
const MONTH_LOC = [
  "styczniu",
  "lutym",
  "marcu",
  "kwietniu",
  "maju",
  "czerwcu",
  "lipcu",
  "sierpniu",
  "wrześniu",
  "październiku",
  "listopadzie",
  "grudniu",
];
export function monthLocative(monthIndex: number): string {
  return MONTH_LOC[monthIndex] ?? "";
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

export const CEL_LABEL: Record<string, string> = {
  sila: "Siła",
  hipertrofia: "Hipertrofia",
  ogolna: "Ogólna sprawność",
};

export const TYP_POMIARU_LABEL: Record<string, string> = {
  ciezar_powtorzenia: "Ciężar × powtórzenia",
  powtorzenia: "Powtórzenia",
  czas: "Czas",
};

export const TRYB_OBCIAZENIA_LABEL: Record<string, string> = {
  calkowity: "Całkowity ciężar (sztanga z gryfem, maszyna)",
  para: "Para hantli (zapis łączny, wpis na hantel)",
  masa_ciala: "Masa ciała (+ opcjonalne obciążenie)",
};

export const STATUS_CWICZENIA_LABEL: Record<string, string> = {
  szkic: "Szkic",
  oczekuje: "Oczekuje",
  opublikowane: "Opublikowane",
  ukryte: "Ukryte",
  odrzucone: "Odrzucone",
};

export const STATUS_KONTA_LABEL: Record<string, string> = {
  aktywne: "Aktywne",
  zablokowane: "Zablokowane",
  niepotwierdzone: "Niepotwierdzone",
};

export const ROLA_LABEL: Record<string, string> = {
  uzytkownik: "Użytkownik",
  admin: "Administrator",
};

export const STATUS_PLANU_LABEL: Record<string, string> = {
  szkic: "Szkic",
  opublikowany: "Opublikowany",
  zarchiwizowany: "Zarchiwizowany",
};

export const STATUS_TRENINGU_LABEL: Record<string, string> = {
  w_toku: "W toku",
  ukonczony: "Ukończony",
  przerwany: "Przerwany",
};
