/**
 * Wspólna warstwa metryk SERIA – używana przez backend, UI i testy.
 * Wszystkie agregaty (objętość, serie, e1RM, rekordy) są liczone WYŁĄCZNIE tymi funkcjami.
 *
 * Konwencje:
 *  - ciezar_kg = całkowite zewnętrzne obciążenie serii (para hantli 2 × 20 kg → 40 kg, sztanga z gryfem).
 *  - masa ciała użytkownika NIGDY nie jest doliczana do objętości.
 *  - seria liczy się do statystyk tylko, gdy ma ustawione `wykonano`.
 */

export type TypPomiaru = "ciezar_powtorzenia" | "powtorzenia" | "czas";
export type TypSerii = "rozgrzewkowa" | "robocza";
export type TrybObciazenia = "calkowity" | "para" | "masa_ciala";

export interface SetLike {
  id?: string;
  typ: TypSerii;
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  wykonano: string | Date | null;
  numer?: number;
}

export interface ExerciseWithSets {
  typ_pomiaru: TypPomiaru;
  serie: SetLike[];
}

/** Planowane serie robocze (wszystkie serie robocze w treningu, wykonane lub nie). */
export function plannedWorkingSetsCount(exercises: ExerciseWithSets[]): number {
  return exercises.reduce((acc, e) => acc + e.serie.filter((s) => s.typ === "robocza").length, 0);
}

/** Zaokrąglenie do praktycznego kroku obciążenia (np. 2,5 kg). */
export function roundToStep(value: number, step: number): number {
  if (step <= 0) return value;
  return round(Math.round(value / step) * step, 2);
}

export function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Domyślny krok obciążenia dla trybu (para hantli: 2 × 1 kg). */
export function loadStep(tryb: TrybObciazenia): number {
  return tryb === "para" ? 2 : 2.5;
}

// ───────── Cele i progresja ─────────

export interface BaseTarget {
  docelowe_serie: number;
  docelowe_powtorzenia: number | null;
  docelowy_ciezar_kg: number | null;
  procent_1rm: number | null;
  docelowy_czas_s: number | null;
  przerwa_s: number;
}

export interface WeekOverride {
  docelowe_serie: number | null;
  docelowe_powtorzenia: number | null;
  docelowy_ciezar_kg: number | null;
  procent_1rm: number | null;
  docelowy_czas_s: number | null;
  przerwa_s: number | null;
}

export interface ResolvedTarget {
  serie: number;
  powtorzenia: number | null;
  czas_s: number | null;
  ciezar_kg: number | null;
  procent_1rm: number | null;
  przerwa_s: number;
  /** opis podstawy obliczeń ciężaru (np. „75% z e1RM 140 kg”) */
  podstawa: string | null;
  /** true gdy cel procentowy, ale brak rekordu – UI prosi o wartość referencyjną */
  wymaga_referencji: boolean;
}

export interface OneRmBasis {
  wartosc: number;
  zrodlo: "1rm" | "e1rm";
}

/**
 * Rozwiązuje cel ćwiczenia planu dla tygodnia realizacji.
 * Priorytet ciężaru: procent 1RM (z rekordu) > indywidualna progresja realizacji > wartość z tygodnia/planu.
 */
export function resolveTarget(
  base: BaseTarget,
  week: WeekOverride | null,
  opts: {
    typ_pomiaru: TypPomiaru;
    tryb: TrybObciazenia;
    progresjaKg?: number | null;
    oneRm?: OneRmBasis | null;
    fmtKg?: (n: number) => string;
  },
): ResolvedTarget {
  const pick = <T>(w: T | null | undefined, b: T): T => (w === null || w === undefined ? b : w);
  const serie = pick(week?.docelowe_serie, base.docelowe_serie);
  const powt = pick(week?.docelowe_powtorzenia, base.docelowe_powtorzenia);
  const czas = pick(week?.docelowy_czas_s, base.docelowy_czas_s);
  const przerwa = pick(week?.przerwa_s, base.przerwa_s);
  const procent = pick(week?.procent_1rm, base.procent_1rm);
  let ciezar = pick(week?.docelowy_ciezar_kg, base.docelowy_ciezar_kg);
  let podstawa: string | null = null;
  let wymaga = false;
  const fmt = opts.fmtKg ?? ((n: number) => `${n} kg`);

  if (opts.typ_pomiaru === "ciezar_powtorzenia" && procent !== null && procent !== undefined) {
    if (opts.oneRm && opts.oneRm.wartosc > 0) {
      ciezar = roundToStep((opts.oneRm.wartosc * procent) / 100, loadStep(opts.tryb));
      podstawa = `${formatPercent(procent)} z ${opts.oneRm.zrodlo === "1rm" ? "1RM" : "szacowanego 1RM"} ${fmt(round(opts.oneRm.wartosc, 1))}`;
    } else {
      wymaga = ciezar === null;
      podstawa = `${formatPercent(procent)} 1RM – brak rekordu, ustaw ciężar ręcznie`;
    }
  } else if (
    opts.typ_pomiaru === "ciezar_powtorzenia" &&
    opts.progresjaKg !== null &&
    opts.progresjaKg !== undefined
  ) {
    ciezar = opts.progresjaKg;
    podstawa = "progresja z poprzednich sesji";
  }
  if (opts.typ_pomiaru !== "ciezar_powtorzenia" && opts.tryb !== "masa_ciala") ciezar = null;

  return {
    serie,
    powtorzenia: opts.typ_pomiaru === "czas" ? null : powt,
    czas_s: opts.typ_pomiaru === "czas" ? czas : null,
    ciezar_kg: ciezar,
    procent_1rm: procent ?? null,
    przerwa_s: przerwa,
    podstawa,
    wymaga_referencji: wymaga,
  };
}

function formatPercent(p: number): string {
  return `${String(round(p, 1)).replace(".", ",")}%`;
}
