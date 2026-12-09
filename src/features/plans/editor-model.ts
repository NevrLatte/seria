/**
 * Model edytora planu: stan formularza trzymany jako teksty z pól,
 * konwersja z/do formatu API i czytelne komunikaty błędów.
 */
import { formatMmSs, formatNumber, parseDecimal, parseMmSs } from "@/lib/format";
import type { PlanDTO } from "@/lib/types";
import { planSchema, type PlanInput } from "@/lib/validation";

export interface WeekRow {
  tydzien: number;
  serie: string;
  powt: string;
  kg: string;
  pct: string;
  czas: string;
}

export interface EdExercise {
  key: string;
  id?: string;
  cw: { id: string; nazwa: string; typ_pomiaru: string; tryb_obciazenia: string };
  serie: string;
  powt: string;
  kg: string;
  pct: string;
  czas: string;
  przerwa: string;
  mode: "kg" | "pct";
  tygodnie: WeekRow[];
}

export interface EdDay {
  key: string;
  id?: string;
  nazwa: string;
  cwiczenia: EdExercise[];
}

export interface Meta {
  nazwa: string;
  opis: string;
  cel: string;
  poziom: string;
  liczba_tygodni: string;
  progresja: boolean;
  krok: string;
  czas: string;
  status: "szkic" | "opublikowany";
  wersja?: number;
}

export const MAX_DAYS = 14;
export const MAX_EXERCISES_PER_DAY = 30;

/** Losowy klucz dla nowych wierszy (React key, zanim wiersz dostanie id z bazy). */
export const newKey = () => Math.random().toString(36).slice(2);

/** Ćwiczenie liczone „na hantlę” zapisujemy w bazie jako łączny ciężar (×2). */
const pairFactor = (c: EdExercise["cw"]) => (c.tryb_obciazenia === "para" ? 2 : 1);

/** Liczba → tekst do pola (pusty tekst, gdy brak wartości). */
const numToText = (n: number | null | undefined, div = 1) =>
  n === null || n === undefined ? "" : formatNumber(n / div, 2).replace(/\s/g, "");

const intOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

const decOrNull = (s: string, mul = 1) => {
  const v = parseDecimal(s);
  return v === null ? null : Math.round(v * mul * 100) / 100;
};

/** Polska odmiana: 1 tydzień, 2–4 tygodnie, 5+ tygodni (z wyjątkiem 12–14). */
export function weeksLabel(w: number) {
  if (w === 1) return "tydzień";
  const few = w % 10 >= 2 && w % 10 <= 4 && (w % 100 < 12 || w % 100 > 14);
  return few ? "tygodnie" : "tygodni";
}

/** Nowe ćwiczenie w dniu z domyślnymi wartościami (3 serie, 10 powt. albo 30 s, przerwa 1:30). */
export function newExercise(cw: EdExercise["cw"]): EdExercise {
  const isTime = cw.typ_pomiaru === "czas";
  return {
    key: newKey(),
    cw,
    serie: "3",
    powt: isTime ? "" : "10",
    kg: "",
    pct: "",
    czas: isTime ? "0:30" : "",
    przerwa: "1:30",
    mode: "kg",
    tygodnie: [],
  };
}

const EMPTY_META: Meta = {
  nazwa: "",
  opis: "",
  cel: "hipertrofia",
  poziom: "poczatkujacy",
  liczba_tygodni: "8",
  progresja: true,
  krok: "2,5",
  czas: "",
  status: "opublikowany",
  wersja: undefined,
};

/** Plan z API → stan formularza. `null` = nowy, pusty plan. */
export function fromDTO(p: PlanDTO | null): { meta: Meta; days: EdDay[] } {
  if (!p) return { meta: EMPTY_META, days: [{ key: newKey(), nazwa: "Dzień A", cwiczenia: [] }] };

  const meta: Meta = {
    nazwa: p.nazwa,
    opis: p.opis ?? "",
    cel: p.cel,
    poziom: p.poziom,
    liczba_tygodni: String(p.liczba_tygodni),
    progresja: p.krok_progresji_kg !== null,
    krok: numToText(p.krok_progresji_kg ?? 2.5),
    czas: p.szacowany_czas_min ? String(p.szacowany_czas_min) : "",
    status: p.status === "szkic" ? "szkic" : "opublikowany",
    wersja: p.wersja,
  };

  const days = p.dni.map((d) => ({
    key: d.id,
    id: d.id,
    nazwa: d.nazwa,
    cwiczenia: d.cwiczenia.map((c): EdExercise => {
      const div = pairFactor(c.cwiczenie);
      return {
        key: c.id,
        id: c.id,
        cw: c.cwiczenie,
        serie: String(c.docelowe_serie),
        powt: c.docelowe_powtorzenia ? String(c.docelowe_powtorzenia) : "",
        kg: numToText(c.docelowy_ciezar_kg, div),
        pct: numToText(c.procent_1rm),
        czas: c.docelowy_czas_s ? formatMmSs(c.docelowy_czas_s) : "",
        przerwa: formatMmSs(c.przerwa_s),
        mode: c.procent_1rm !== null ? "pct" : "kg",
        tygodnie: c.tygodnie.map((t) => ({
          tydzien: t.tydzien,
          serie: t.docelowe_serie ? String(t.docelowe_serie) : "",
          powt: t.docelowe_powtorzenia ? String(t.docelowe_powtorzenia) : "",
          kg: numToText(t.docelowy_ciezar_kg, div),
          pct: numToText(t.procent_1rm),
          czas: t.docelowy_czas_s ? formatMmSs(t.docelowy_czas_s) : "",
        })),
      };
    }),
  }));

  return { meta, days };
}

/** Nadpisania jednego ćwiczenia na poszczególne tygodnie (puste tygodnie są pomijane). */
function weekOverrides(c: EdExercise, numWeeks: number) {
  const mul = pairFactor(c.cw);
  const isTime = c.cw.typ_pomiaru === "czas";
  const isLoad = c.cw.typ_pomiaru === "ciezar_powtorzenia";
  return c.tygodnie
    .filter((t) => t.tydzien <= numWeeks)
    .map((t) => ({
      tydzien: t.tydzien,
      docelowe_serie: intOrNull(t.serie),
      docelowe_powtorzenia: isTime ? null : intOrNull(t.powt),
      docelowy_ciezar_kg: !isTime && c.mode === "kg" ? decOrNull(t.kg, mul) : null,
      procent_1rm: isLoad && c.mode === "pct" ? decOrNull(t.pct) : null,
      docelowy_czas_s: isTime ? parseMmSs(t.czas) : null,
      przerwa_s: null,
    }))
    .filter(
      (t) =>
        t.docelowe_serie ||
        t.docelowe_powtorzenia ||
        t.docelowy_ciezar_kg !== null ||
        t.procent_1rm ||
        t.docelowy_czas_s,
    );
}

/** Stan formularza → surowe dane do walidacji schematem `planSchema`. */
function toInput(meta: Meta, days: EdDay[]): unknown {
  const numWeeks = Number(meta.liczba_tygodni);
  return {
    wersja: meta.wersja,
    nazwa: meta.nazwa,
    opis: meta.opis.trim() || null,
    cel: meta.cel,
    poziom: meta.poziom,
    liczba_tygodni: numWeeks,
    krok_progresji_kg: meta.progresja ? (parseDecimal(meta.krok) ?? Number.NaN) : null,
    szacowany_czas_min: intOrNull(meta.czas),
    status: meta.status,
    dni: days.map((d) => ({
      id: d.id,
      nazwa: d.nazwa,
      cwiczenia: d.cwiczenia.map((c) => {
        const mul = pairFactor(c.cw);
        const isTime = c.cw.typ_pomiaru === "czas";
        const isLoad = c.cw.typ_pomiaru === "ciezar_powtorzenia";
        return {
          id: c.id,
          cwiczenie_id: c.cw.id,
          docelowe_serie: Number(c.serie),
          docelowe_powtorzenia: isTime ? null : intOrNull(c.powt),
          docelowy_ciezar_kg: !isTime && (c.mode === "kg" || !isLoad) ? decOrNull(c.kg, mul) : null,
          procent_1rm: isLoad && c.mode === "pct" ? decOrNull(c.pct) : null,
          docelowy_czas_s: isTime ? parseMmSs(c.czas) : null,
          przerwa_s: parseMmSs(c.przerwa) ?? 90,
          tygodnie: weekOverrides(c, numWeeks),
        };
      }),
    })),
  };
}

/** Ćwiczenia bez powtórzeń (albo bez czasu) – schemat ich nie wymaga, ale plan bez nich jest bezużyteczny. */
function missingTargets(days: EdDay[]) {
  return days.flatMap((d) =>
    d.cwiczenia
      .filter((c) => (c.cw.typ_pomiaru === "czas" ? !parseMmSs(c.czas) : !c.powt.trim()))
      .map(
        (c) =>
          `${d.nazwa} · ${c.cw.nazwa}: ${c.cw.typ_pomiaru === "czas" ? "podaj czas" : "podaj powtórzenia"}`,
      ),
  );
}

/**
 * Waliduje formularz. Zwraca dane gotowe do wysłania albo do 5 komunikatów
 * z nazwą dnia i ćwiczenia, których dotyczą.
 */
export function validatePlan(
  meta: Meta,
  days: EdDay[],
): { ok: true; data: PlanInput } | { ok: false; errors: string[] } {
  const parsed = planSchema.safeParse(toInput(meta, days));
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 5).map((issue) => {
      const [section, dayIdx, sub, exIdx] = issue.path;
      if (section !== "dni" || typeof dayIdx !== "number") return issue.message;
      const d = days[dayIdx];
      const ex = sub === "cwiczenia" && typeof exIdx === "number" ? d?.cwiczenia[exIdx] : null;
      return `${d?.nazwa ?? "Dzień"}${ex ? ` · ${ex.cw.nazwa}` : ""}: ${issue.message}`;
    });
    return { ok: false, errors };
  }
  const missing = missingTargets(days);
  if (missing.length) return { ok: false, errors: missing.slice(0, 5) };
  return { ok: true, data: parsed.data };
}
