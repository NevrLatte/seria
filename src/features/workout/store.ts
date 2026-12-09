/**
 * Lokalny magazyn treningu (local-first). Każda operacja:
 *   1) zmienia trening w IndexedDB,
 *   2) dopisuje mutację do outboxa – w tej samej transakcji,
 *   3) wyzwala synchronizację.
 * Ta sama ścieżka działa online i offline.
 */
import type { LocalWorkout, OutboxEntry, SeriaDB } from "@/lib/offline/db";
import { syncSoon, refreshPending } from "@/lib/offline/sync";
import type { OfflinePackage } from "@/server/stats";
import type { WorkoutDTO } from "@/server/workouts";
import { isDone } from "@/lib/metrics";

type Ex = WorkoutDTO["cwiczenia"][number];
type SetRow = Ex["serie"][number];
export type PackageExercise = OfflinePackage["cwiczenia"][number];

const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

export async function getActive(db: SeriaDB) {
  return db.workouts.where("lokalnie").equals("aktywny").first();
}

async function enqueue(
  db: SeriaDB,
  e: Omit<OutboxEntry, "client_mutation_id" | "czas" | "status" | "proby"> & { czas?: string },
) {
  if (e.scal) {
    const existing = await db.outbox
      .where("scal")
      .equals(e.scal)
      .filter((x) => x.status === "oczekuje" && !x.wysylane)
      .last();
    if (existing && (existing.typ === e.typ || (existing.typ === "seria.dodaj" && e.typ === "seria.zmien"))) {
      const merged = { ...existing.dane, ...e.dane, id: existing.dane.id };
      await db.outbox.update(existing.seq!, { dane: merged });
      return;
    }
  }
  await db.outbox.add({
    client_mutation_id: uuid(),
    czas: e.czas ?? nowIso(),
    status: "oczekuje",
    proby: 0,
    typ: e.typ,
    dane: e.dane,
    baza_wersja: e.baza_wersja,
    workout_id: e.workout_id,
    scal: e.scal ?? null,
  });
}

async function change(db: SeriaDB, workoutId: string, fn: (w: LocalWorkout) => Promise<void> | void) {
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) throw new Error("Nie znaleziono treningu na urządzeniu");
    await fn(w);
    w.zmieniono_lokalnie = Date.now();
    await db.workouts.put(w);
  });
  void refreshPending();
  syncSoon();
}

function findSet(w: LocalWorkout, setId: string): { ex: Ex; set: SetRow } | null {
  for (const ex of w.cwiczenia) for (const set of ex.serie) if (set.id === setId) return { ex, set };
  return null;
}

// ───────── Budowanie treningu ─────────

export interface NewExercise {
  cwiczenie_id: string;
  cwiczenie_planu_id: string | null;
  nazwa: string;
  slug: string;
  typ_pomiaru: "ciezar_powtorzenia" | "powtorzenia" | "czas";
  tryb_obciazenia: "calkowity" | "para" | "masa_ciala";
  jednostronne: boolean;
  cel: {
    serie: number;
    powtorzenia: number | null;
    czas_s: number | null;
    ciezar_kg: number | null;
    procent_1rm: number | null;
    przerwa_s: number | null;
    podstawa: string | null;
  };
  /** opcjonalne wartości startowe serii (np. z poprzedniego treningu) */
  serie?: {
    typ: "rozgrzewkowa" | "robocza";
    ciezar_kg: number | null;
    powtorzenia: number | null;
    czas_s: number | null;
  }[];
}

function makeExercise(n: NewExercise, kolejnosc: number): Ex {
  const sets: SetRow[] = (
    n.serie ??
    Array.from({ length: Math.max(1, n.cel.serie) }, () => ({
      typ: "robocza" as const,
      ciezar_kg: n.cel.ciezar_kg,
      powtorzenia: n.cel.powtorzenia,
      czas_s: n.cel.czas_s,
    }))
  ).map((s, i) => ({
    id: uuid(),
    numer: i + 1,
    typ: s.typ,
    ciezar_kg: s.ciezar_kg,
    powtorzenia: s.powtorzenia,
    czas_s: s.czas_s,
    rpe: null,
    wykonano: null,
    wersja: 1,
  }));
  return {
    id: uuid(),
    cwiczenie_id: n.cwiczenie_id,
    cwiczenie_planu_id: n.cwiczenie_planu_id,
    slug: n.slug,
    jednostronne: n.jednostronne,
    kolejnosc,
    notatka: null,
    wersja: 1,
    migawka: {
      nazwa_cwiczenia: n.nazwa,
      typ_pomiaru: n.typ_pomiaru,
      tryb_obciazenia: n.tryb_obciazenia,
      cel_serie: n.cel.serie,
      cel_powtorzenia: n.typ_pomiaru === "czas" ? null : n.cel.powtorzenia,
      cel_czas_s: n.typ_pomiaru === "czas" ? n.cel.czas_s : null,
      cel_ciezar_kg: n.cel.ciezar_kg,
      cel_procent_1rm: n.cel.procent_1rm,
      cel_przerwa_s: n.cel.przerwa_s,
      podstawa_ciezaru: n.cel.podstawa,
    },
    serie: sets,
  };
}

function exercisePayload(e: Ex) {
  return {
    id: e.id,
    cwiczenie_id: e.cwiczenie_id,
    cwiczenie_planu_id: e.cwiczenie_planu_id,
    kolejnosc: e.kolejnosc,
    notatka: e.notatka,
    migawka: e.migawka,
    serie: e.serie.map((s) => ({
      id: s.id,
      numer: s.numer,
      typ: s.typ,
      ciezar_kg: s.ciezar_kg,
      powtorzenia: s.powtorzenia,
      czas_s: s.czas_s,
      rpe: s.rpe,
      wykonano: s.wykonano,
    })),
  };
}

/** Ćwiczenie dowolne: wartości startowe z ostatniego wyniku (bez kopiowania „wykonano”). */
export function freeExercise(
  p: PackageExercise,
  last?: OfflinePackage["ostatnie_wyniki"][string],
): NewExercise {
  const working = last?.serie.filter((s) => s.typ === "robocza") ?? [];
  return {
    cwiczenie_id: p.id,
    cwiczenie_planu_id: null,
    nazwa: p.nazwa,
    slug: p.slug,
    typ_pomiaru: p.typ_pomiaru,
    tryb_obciazenia: p.tryb_obciazenia,
    jednostronne: p.jednostronne,
    cel: {
      serie: working.length || 3,
      powtorzenia: working[0]?.powtorzenia ?? (p.typ_pomiaru === "czas" ? null : 10),
      czas_s: working[0]?.czas_s ?? (p.typ_pomiaru === "czas" ? 30 : null),
      ciezar_kg: working[0]?.ciezar_kg ?? null,
      procent_1rm: null,
      przerwa_s: null,
      podstawa: null,
    },
    serie: working.length
      ? working.map((s) => ({
          typ: "robocza" as const,
          ciezar_kg: s.ciezar_kg,
          powtorzenia: s.powtorzenia,
          czas_s: s.czas_s,
        }))
      : undefined,
  };
}

export async function startWorkout(
  db: SeriaDB,
  opts: {
    tytul: string;
    nazwa_planu?: string | null;
    realizacja_id: string | null;
    dzien_planu_id: string | null;
    tydzien?: number | null;
    cwiczenia: NewExercise[];
  },
): Promise<string> {
  const existing = await getActive(db);
  if (existing) return existing.id; // wznawiamy zamiast tworzyć duplikat
  const id = uuid();
  const rozpoczeto = nowIso();
  const cwiczenia = opts.cwiczenia.map((c, i) => makeExercise(c, i + 1));
  const w: LocalWorkout = {
    id,
    tytul: opts.tytul.slice(0, 80),
    nazwa_planu: opts.nazwa_planu ?? null,
    realizacja_id: opts.realizacja_id,
    dzien_planu_id: opts.dzien_planu_id,
    tydzien_realizacji: opts.tydzien ?? null,
    rozpoczeto,
    zakonczono: null,
    status: "w_toku",
    notatki: null,
    wersja: 1,
    zalicza_dzien: false,
    cwiczenia,
    lokalnie: "aktywny",
    podsumowanie: null,
    zmieniono_lokalnie: Date.now(),
  };
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    if (await getActive(db)) throw new Error("Trening już trwa");
    await db.workouts.put(w);
    await enqueue(db, {
      typ: "trening.start",
      workout_id: id,
      baza_wersja: null,
      dane: {
        id,
        tytul: w.tytul,
        realizacja_id: w.realizacja_id,
        dzien_planu_id: w.dzien_planu_id,
        rozpoczeto,
        notatki: null,
        cwiczenia: cwiczenia.map(exercisePayload),
      },
    });
  });
  void refreshPending();
  syncSoon(50);
  return id;
}

// ───────── Serie ─────────

export type SetChanges = Partial<
  Pick<SetRow, "typ" | "ciezar_kg" | "powtorzenia" | "czas_s" | "rpe" | "wykonano">
>;

// Zapisy w toku: np. pole ciężaru zatwierdza wartość przy utracie fokusu, a zaraz potem użytkownik stuka „OK”.
const inFlight = new Set<Promise<unknown>>();
/** Czeka, aż zakończą się wszystkie rozpoczęte zapisy serii. */
export async function settled() {
  while (inFlight.size) await Promise.allSettled([...inFlight]);
}

export function updateSet(db: SeriaDB, workoutId: string, setId: string, changes: SetChanges) {
  const p = change(db, workoutId, async (w) => {
    const f = findSet(w, setId);
    if (!f) return;
    Object.assign(f.set, changes);
    await enqueue(db, {
      typ: "seria.zmien",
      workout_id: workoutId,
      baza_wersja: f.set.wersja,
      scal: `seria:${setId}`,
      dane: { id: setId, ...changes },
    });
  });
  inFlight.add(p);
  void p.finally(() => inFlight.delete(p)).catch(() => undefined);
  return p;
}

/** Aktualny stan serii prosto z IndexedDB (po zakończeniu zapisów w toku). */
export async function freshSet(db: SeriaDB, workoutId: string, setId: string) {
  await settled();
  const w = await db.workouts.get(workoutId);
  return w ? (findSet(w, setId)?.set ?? null) : null;
}

export async function addSet(
  db: SeriaDB,
  workoutId: string,
  exerciseId: string,
  typ: "robocza" | "rozgrzewkowa",
) {
  await change(db, workoutId, async (w) => {
    const ex = w.cwiczenia.find((e) => e.id === exerciseId);
    if (!ex) return;
    const ref = [...ex.serie].reverse().find((s) => s.typ === typ) ?? ex.serie[ex.serie.length - 1];
    const s: SetRow = {
      id: uuid(),
      numer: ex.serie.length + 1,
      typ,
      ciezar_kg:
        typ === "rozgrzewkowa" && ref?.ciezar_kg
          ? Math.round((ref.ciezar_kg * 0.5) / 2.5) * 2.5
          : (ref?.ciezar_kg ?? ex.migawka.cel_ciezar_kg),
      powtorzenia:
        ex.migawka.typ_pomiaru === "czas" ? null : (ref?.powtorzenia ?? ex.migawka.cel_powtorzenia),
      czas_s: ex.migawka.typ_pomiaru === "czas" ? (ref?.czas_s ?? ex.migawka.cel_czas_s ?? 30) : null,
      rpe: null,
      wykonano: null,
      wersja: 1,
    };
    // rozgrzewka trafia przed serie robocze
    if (typ === "rozgrzewkowa") {
      const firstWorking = ex.serie.findIndex((x) => x.typ === "robocza");
      const idx = firstWorking === -1 ? ex.serie.length : firstWorking;
      ex.serie.splice(idx, 0, s);
    } else ex.serie.push(s);
    ex.serie.forEach((x, i) => (x.numer = i + 1));
    await enqueue(db, {
      typ: "seria.dodaj",
      workout_id: workoutId,
      baza_wersja: null,
      scal: `seria:${s.id}`,
      dane: {
        id: s.id,
        cwiczenie_treningu_id: ex.id,
        numer: s.numer,
        typ: s.typ,
        ciezar_kg: s.ciezar_kg,
        powtorzenia: s.powtorzenia,
        czas_s: s.czas_s,
        rpe: null,
        wykonano: null,
      },
    });
    // przesunięte numery kolejnych serii – serwer przenumeruje sam (kolizja numeru → koniec, potem spójna numeracja)
  });
}

export async function removeSet(db: SeriaDB, workoutId: string, setId: string) {
  await change(db, workoutId, async (w) => {
    const f = findSet(w, setId);
    if (!f) return;
    f.ex.serie = f.ex.serie.filter((s) => s.id !== setId);
    f.ex.serie.forEach((x, i) => (x.numer = i + 1));
    const pending = await db.outbox
      .where("scal")
      .equals(`seria:${setId}`)
      .filter((x) => x.status === "oczekuje" && !x.wysylane)
      .toArray();
    const unsentAdd = pending.find((p) => p.typ === "seria.dodaj");
    await db.outbox.bulkDelete(pending.map((p) => p.seq!));
    if (!unsentAdd)
      await enqueue(db, { typ: "seria.usun", workout_id: workoutId, baza_wersja: null, dane: { id: setId } });
  });
}

// ───────── Ćwiczenia ─────────

export async function addExercise(db: SeriaDB, workoutId: string, n: NewExercise) {
  let newId = "";
  await change(db, workoutId, async (w) => {
    const ex = makeExercise(n, w.cwiczenia.length + 1);
    newId = ex.id;
    w.cwiczenia.push(ex);
    await enqueue(db, {
      typ: "cwiczenie.dodaj",
      workout_id: workoutId,
      baza_wersja: null,
      dane: { ...exercisePayload(ex), trening_id: workoutId },
    });
  });
  return newId;
}

export async function removeExercise(db: SeriaDB, workoutId: string, exerciseId: string) {
  await change(db, workoutId, async (w) => {
    w.cwiczenia = w.cwiczenia.filter((e) => e.id !== exerciseId);
    w.cwiczenia.forEach((e, i) => (e.kolejnosc = i + 1));
    await enqueue(db, {
      typ: "cwiczenie.usun",
      workout_id: workoutId,
      baza_wersja: null,
      dane: { id: exerciseId },
    });
  });
}

export async function moveExercise(db: SeriaDB, workoutId: string, exerciseId: string, dir: -1 | 1) {
  await change(db, workoutId, async (w) => {
    const i = w.cwiczenia.findIndex((e) => e.id === exerciseId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= w.cwiczenia.length) return;
    [w.cwiczenia[i], w.cwiczenia[j]] = [w.cwiczenia[j], w.cwiczenia[i]];
    w.cwiczenia.forEach((e, k) => (e.kolejnosc = k + 1));
    await enqueue(db, {
      typ: "cwiczenie.kolejnosc",
      workout_id: workoutId,
      baza_wersja: null,
      scal: `kolejnosc:${workoutId}`,
      dane: { trening_id: workoutId, kolejnosc: w.cwiczenia.map((e) => e.id) },
    });
  });
}

export async function setExerciseNote(db: SeriaDB, workoutId: string, exerciseId: string, notatka: string) {
  await change(db, workoutId, async (w) => {
    const ex = w.cwiczenia.find((e) => e.id === exerciseId);
    if (!ex) return;
    ex.notatka = notatka || null;
    await enqueue(db, {
      typ: "cwiczenie.notatka",
      workout_id: workoutId,
      baza_wersja: null,
      scal: `notatka:${exerciseId}`,
      dane: { id: exerciseId, notatka: notatka || null },
    });
  });
}

export async function updateWorkoutMeta(
  db: SeriaDB,
  workoutId: string,
  changes: { tytul?: string; notatki?: string | null },
) {
  await change(db, workoutId, async (w) => {
    if (changes.tytul !== undefined) w.tytul = changes.tytul;
    if (changes.notatki !== undefined) w.notatki = changes.notatki;
    await enqueue(db, {
      typ: "trening.aktualizuj",
      workout_id: workoutId,
      baza_wersja: null,
      scal: `meta:${workoutId}`,
      dane: { id: workoutId, ...changes },
    });
  });
}

// ───────── Zakończenie ─────────

export function doneSetsCount(w: LocalWorkout) {
  return w.cwiczenia.reduce((a, e) => a + e.serie.filter(isDone).length, 0);
}

export async function finishWorkout(db: SeriaDB, workoutId: string) {
  await change(db, workoutId, async (w) => {
    if (doneSetsCount(w) === 0)
      throw new Error("Zaznacz co najmniej jedną wykonaną serię albo przerwij trening.");
    const end = nowIso();
    // lustrzane odbicie logiki serwera: zostają tylko wykonane serie
    w.cwiczenia = w.cwiczenia
      .map((e) => ({ ...e, serie: e.serie.filter(isDone).map((s, i) => ({ ...s, numer: i + 1 })) }))
      .filter((e) => e.serie.length > 0 || e.notatka);
    w.cwiczenia.forEach((e, i) => (e.kolejnosc = i + 1));
    w.status = "ukonczony";
    w.zakonczono = end;
    w.lokalnie = "archiwum";
    await enqueue(db, {
      typ: "trening.zakoncz",
      workout_id: workoutId,
      baza_wersja: null,
      dane: { id: workoutId, zakonczono: end },
    });
  });
}

export async function abandonWorkout(db: SeriaDB, workoutId: string) {
  await change(db, workoutId, async (w) => {
    const end = nowIso();
    if (doneSetsCount(w) === 0) {
      // pusty trening – anulowanie (usunięcie)
      w.status = "przerwany";
      w.zakonczono = end;
      w.lokalnie = "archiwum";
      await enqueue(db, {
        typ: "trening.anuluj",
        workout_id: workoutId,
        baza_wersja: null,
        dane: { id: workoutId },
      });
      return;
    }
    w.cwiczenia = w.cwiczenia.map((e) => ({ ...e, serie: e.serie.filter(isDone) }));
    w.status = "przerwany";
    w.zakonczono = end;
    w.lokalnie = "archiwum";
    await enqueue(db, {
      typ: "trening.przerwij",
      workout_id: workoutId,
      baza_wersja: null,
      dane: { id: workoutId, zakonczono: end },
    });
  });
}

// ───────── Rozwiązywanie konfliktów ─────────

export async function retryEntry(db: SeriaDB, seq: number, patch: Partial<OutboxEntry> = {}) {
  await db.outbox.update(seq, { status: "oczekuje", blad: null, wysylane: false, ...patch });
  void refreshPending();
  syncSoon(50);
}

export async function dropEntry(db: SeriaDB, seq: number) {
  await db.outbox.delete(seq);
  void refreshPending();
  syncSoon(50);
}

/** Konflikt serii: użyj wartości z serwera (lokalna zmiana porzucona). */
export async function acceptServerSet(db: SeriaDB, entry: OutboxEntry) {
  const server = (entry.blad?.details as { serwer?: SetRow } | undefined)?.serwer;
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    const w = await db.workouts.get(entry.workout_id);
    if (w && server) {
      const f = findSet(w, server.id);
      if (f) Object.assign(f.set, server);
      await db.workouts.put(w);
    }
    await db.outbox.delete(entry.seq!);
  });
  void refreshPending();
  syncSoon(50);
}

/** Konflikt serii: zachowaj lokalną wersję (wyślij ponownie z nową wersją bazową). */
export async function keepLocalSet(db: SeriaDB, entry: OutboxEntry) {
  const server = (entry.blad?.details as { serwer?: SetRow } | undefined)?.serwer;
  await retryEntry(db, entry.seq!, { baza_wersja: server?.wersja ?? null });
}

/** Odkłada lokalny trening (konflikt z aktywnym treningiem na serwerze) – nic nie jest usuwane. */
export async function shelveWorkout(db: SeriaDB, workoutId: string) {
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    await db.workouts.update(workoutId, { lokalnie: "odlozony" });
    await db.outbox
      .where("workout_id")
      .equals(workoutId)
      .modify((e) => {
        e.status = "wstrzymane";
        e.wysylane = false;
      });
  });
  void refreshPending();
}

/** Wysyła odłożony trening ponownie (po zakończeniu treningu aktywnego na serwerze). */
export async function resumeShelved(db: SeriaDB, workoutId: string) {
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) return;
    const active = await getActive(db);
    await db.workouts.update(workoutId, {
      lokalnie: w.status === "w_toku" && !active ? "aktywny" : "archiwum",
    });
    await db.outbox
      .where("workout_id")
      .equals(workoutId)
      .modify((e) => {
        e.status = "oczekuje";
        e.blad = null;
      });
  });
  void refreshPending();
  syncSoon(50);
}

/** Jawne usunięcie lokalnych danych treningu (po potwierdzeniu użytkownika). */
export async function discardLocalWorkout(db: SeriaDB, workoutId: string) {
  await db.transaction("rw", db.workouts, db.outbox, async () => {
    await db.outbox.where("workout_id").equals(workoutId).delete();
    await db.workouts.delete(workoutId);
  });
  void refreshPending();
  syncSoon(50);
}
