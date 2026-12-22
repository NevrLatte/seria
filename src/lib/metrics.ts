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
export type TypRekordu = "jeden_rm" | "e1rm" | "max_powtorzen" | "max_czas";

export interface SetLike {
  id?: string;
  typ: TypSerii;
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  wykonano: string | Date | null;
  numer?: number;
}

/** Zakres powtórzeń, dla którego liczymy szacowany 1RM (Epley). Udokumentowane w docs/architecture.md. */
export const E1RM_MIN_REPS = 1;
export const E1RM_MAX_REPS = 10;

const EPS = 1e-6;

export function isDone(s: Pick<SetLike, "wykonano">): boolean {
  return s.wykonano !== null && s.wykonano !== undefined;
}

export function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

/** Objętość jednej serii w kg (ciężar zewnętrzny × powtórzenia). Rozgrzewki wliczane (podpis „wszystkie serie”). */
export function setVolume(s: SetLike, typPomiaru: TypPomiaru): number {
  if (!isDone(s) || typPomiaru !== "ciezar_powtorzenia") return 0;
  if (!isFiniteNumber(s.ciezar_kg) || !isFiniteNumber(s.powtorzenia)) return 0;
  if (s.ciezar_kg <= 0 || s.powtorzenia <= 0) return 0;
  return round(s.ciezar_kg * s.powtorzenia, 4);
}

export function exerciseVolume(sets: SetLike[], typPomiaru: TypPomiaru): number {
  return round(
    sets.reduce((acc, s) => acc + setVolume(s, typPomiaru), 0),
    4,
  );
}

export interface ExerciseWithSets {
  typ_pomiaru: TypPomiaru;
  serie: SetLike[];
}

export function workoutVolume(exercises: ExerciseWithSets[]): number {
  return round(
    exercises.reduce((acc, e) => acc + exerciseVolume(e.serie, e.typ_pomiaru), 0),
    4,
  );
}

/** Wszystkie wykonane serie (rozgrzewkowe + robocze) – kolumna „Serie” w historii. */
export function doneSetsCount(exercises: ExerciseWithSets[]): number {
  return exercises.reduce((acc, e) => acc + e.serie.filter(isDone).length, 0);
}

/** Wykonane serie robocze. */
export function doneWorkingSetsCount(exercises: ExerciseWithSets[]): number {
  return exercises.reduce(
    (acc, e) => acc + e.serie.filter((s) => isDone(s) && s.typ === "robocza").length,
    0,
  );
}

/** Planowane serie robocze (wszystkie serie robocze w treningu, wykonane lub nie). */
export function plannedWorkingSetsCount(exercises: ExerciseWithSets[]): number {
  return exercises.reduce((acc, e) => acc + e.serie.filter((s) => s.typ === "robocza").length, 0);
}

/** Czas treningu w ms: zakonczono − rozpoczeto lub teraz − rozpoczeto. */
export function workoutDurationMs(
  rozpoczeto: string | Date,
  zakonczono: string | Date | null,
  now = Date.now(),
): number {
  const start = new Date(rozpoczeto).getTime();
  const end = zakonczono ? new Date(zakonczono).getTime() : now;
  return Math.max(0, end - start);
}

/** Wzór Epleya: ciężar × (1 + powtórzenia/30); przy 1 powtórzeniu zwraca ciężar. */
export function epley(weight: number, reps: number): number {
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

/** Szacowany 1RM z serii lub null, jeśli seria się nie kwalifikuje. */
export function setE1rm(s: SetLike, typPomiaru: TypPomiaru): number | null {
  if (typPomiaru !== "ciezar_powtorzenia" || !isDone(s) || s.typ !== "robocza") return null;
  if (!isFiniteNumber(s.ciezar_kg) || !isFiniteNumber(s.powtorzenia)) return null;
  if (s.ciezar_kg <= 0) return null;
  if (s.powtorzenia < E1RM_MIN_REPS || s.powtorzenia > E1RM_MAX_REPS) return null;
  return epley(s.ciezar_kg, s.powtorzenia);
}

/** Rzeczywisty 1RM: seria robocza z dokładnie 1 powtórzeniem. */
export function setTrue1rm(s: SetLike, typPomiaru: TypPomiaru): number | null {
  if (typPomiaru !== "ciezar_powtorzenia" || !isDone(s) || s.typ !== "robocza") return null;
  if (!isFiniteNumber(s.ciezar_kg) || s.ciezar_kg <= 0 || s.powtorzenia !== 1) return null;
  return s.ciezar_kg;
}

/** Wartości kandydujące do rekordów osobistych z jednej serii. */
export function recordCandidates(s: SetLike, typPomiaru: TypPomiaru): Partial<Record<TypRekordu, number>> {
  const out: Partial<Record<TypRekordu, number>> = {};
  if (!isDone(s) || s.typ !== "robocza") return out;
  if (typPomiaru === "ciezar_powtorzenia") {
    const one = setTrue1rm(s, typPomiaru);
    if (one !== null) out.jeden_rm = one;
    const e = setE1rm(s, typPomiaru);
    if (e !== null) out.e1rm = e;
  } else if (typPomiaru === "powtorzenia") {
    if (isFiniteNumber(s.powtorzenia) && s.powtorzenia > 0) out.max_powtorzen = s.powtorzenia;
  } else if (typPomiaru === "czas") {
    if (isFiniteNumber(s.czas_s) && s.czas_s > 0) out.max_czas = s.czas_s;
  }
  return out;
}

export interface ChronoSet extends SetLike {
  id: string;
  /** moment, od którego liczy się kolejność (wykonano serii lub zakończenie treningu) */
  at: string | Date;
  numer: number;
}

export interface RecordEvent {
  seria_id: string;
  typ: TypRekordu;
  wartosc: number;
  ustanowiono: Date;
}

/** Deterministyczne sortowanie serii chronologicznie (data, numer, id). */
export function chronoCompare(a: ChronoSet, b: ChronoSet): number {
  const ta = new Date(a.at).getTime();
  const tb = new Date(b.at).getTime();
  if (ta !== tb) return ta - tb;
  if (a.numer !== b.numer) return a.numer - b.numer;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Odtwarza chronologicznie zdarzenia rekordów dla jednego ćwiczenia jednego użytkownika.
 * Pierwszy ważny wynik jest rekordem; kolejny tylko gdy ŚCIŚLE większy od dotychczasowego.
 */
export function replayRecords(sets: ChronoSet[], typPomiaru: TypPomiaru): RecordEvent[] {
  const sorted = [...sets].sort(chronoCompare);
  const best: Partial<Record<TypRekordu, number>> = {};
  const events: RecordEvent[] = [];
  for (const s of sorted) {
    const cands = recordCandidates(s, typPomiaru);
    for (const [typ, val] of Object.entries(cands) as [TypRekordu, number][]) {
      const prev = best[typ];
      if (prev === undefined || val > prev + EPS) {
        best[typ] = val;
        events.push({ seria_id: s.id, typ, wartosc: round(val, 4), ustanowiono: new Date(s.at) });
      }
    }
  }
  return events;
}

export interface BestSetResult {
  id: string;
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  e1rm: number | null;
  at: Date;
}

/**
 * Najlepsza seria w zakresie.
 * ciężar: najwyższy e1RM (remis: większy ciężar, więcej powtórzeń, wcześniejsza data, id);
 *   gdy brak serii kwalifikujących się do e1RM – największy ciężar, potem powtórzenia.
 * powtórzenia: maks. powtórzeń; czas: najdłuższy czas.
 */
export function bestSet(sets: ChronoSet[], typPomiaru: TypPomiaru): BestSetResult | null {
  const working = sets.filter((s) => isDone(s) && s.typ === "robocza");
  if (working.length === 0) return null;
  const byChrono = (a: ChronoSet, b: ChronoSet) => chronoCompare(a, b);
  let pick: ChronoSet | undefined;
  if (typPomiaru === "ciezar_powtorzenia") {
    const withE = working
      .map((s) => ({ s, e: setE1rm(s, typPomiaru) }))
      .filter((x): x is { s: ChronoSet; e: number } => x.e !== null);
    if (withE.length > 0) {
      withE.sort(
        (a, b) =>
          (Math.abs(b.e - a.e) > EPS ? b.e - a.e : 0) ||
          (b.s.ciezar_kg ?? 0) - (a.s.ciezar_kg ?? 0) ||
          (b.s.powtorzenia ?? 0) - (a.s.powtorzenia ?? 0) ||
          byChrono(a.s, b.s),
      );
      pick = withE[0].s;
    } else {
      const valid = working.filter((s) => isFiniteNumber(s.ciezar_kg) && isFiniteNumber(s.powtorzenia));
      valid.sort(
        (a, b) =>
          (b.ciezar_kg ?? 0) - (a.ciezar_kg ?? 0) ||
          (b.powtorzenia ?? 0) - (a.powtorzenia ?? 0) ||
          byChrono(a, b),
      );
      pick = valid[0];
    }
  } else if (typPomiaru === "powtorzenia") {
    const valid = working.filter((s) => isFiniteNumber(s.powtorzenia) && (s.powtorzenia ?? 0) > 0);
    valid.sort(
      (a, b) =>
        (b.powtorzenia ?? 0) - (a.powtorzenia ?? 0) ||
        (b.ciezar_kg ?? 0) - (a.ciezar_kg ?? 0) ||
        byChrono(a, b),
    );
    pick = valid[0];
  } else {
    const valid = working.filter((s) => isFiniteNumber(s.czas_s) && (s.czas_s ?? 0) > 0);
    valid.sort((a, b) => (b.czas_s ?? 0) - (a.czas_s ?? 0) || byChrono(a, b));
    pick = valid[0];
  }
  if (!pick) return null;
  return {
    id: pick.id,
    ciezar_kg: pick.ciezar_kg,
    powtorzenia: pick.powtorzenia,
    czas_s: pick.czas_s,
    e1rm: setE1rm(pick, typPomiaru),
    at: new Date(pick.at),
  };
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

/**
 * Czy ćwiczenie spełniło cel do progresji liniowej:
 * wszystkie planowane serie robocze wykonane z co najmniej docelowymi powtórzeniami i ciężarem.
 * Rozgrzewki ignorowane; dodatkowe serie nie zastępują planowanych (liczy się `cel_serie` pierwszych serii roboczych).
 */
export function meetsProgressionGoal(
  sets: SetLike[],
  target: { cel_serie: number | null; cel_powtorzenia: number | null; cel_ciezar_kg: number | null },
): boolean {
  if (!target.cel_serie || !target.cel_powtorzenia || target.cel_ciezar_kg === null) return false;
  const working = sets
    .filter((s) => s.typ === "robocza")
    .sort((a, b) => (a.numer ?? 0) - (b.numer ?? 0))
    .slice(0, target.cel_serie);
  if (working.length < target.cel_serie) return false;
  return working.every(
    (s) =>
      isDone(s) &&
      isFiniteNumber(s.powtorzenia) &&
      s.powtorzenia >= (target.cel_powtorzenia ?? 0) &&
      isFiniteNumber(s.ciezar_kg) &&
      s.ciezar_kg + EPS >= (target.cel_ciezar_kg ?? 0),
  );
}
