/** Wspólne pomocniki: kontekst żądania, sprawdzanie własności, numeracja, walidacja serii. */
import { type Tx } from "../db";
import { ApiError, conflict, notFound } from "../errors";
import { type TypPomiaru } from "@/lib/metrics";

export interface Ctx {
  userId: string;
  device: string;
  tz: string;
}

export async function ownedWorkout(tx: Tx, userId: string, id: string, requireInProgress = true) {
  const t = await tx.trening.findUnique({ where: { id } });
  if (!t || t.uzytkownik_id !== userId) throw notFound("Nie znaleziono treningu");
  if (requireInProgress && t.status !== "w_toku")
    throw conflict("trening_zakonczony", "Ten trening został już zakończony (np. na innym urządzeniu).", {
      status: t.status,
    });
  return t;
}

export async function ownedExercise(tx: Tx, userId: string, id: string) {
  const c = await tx.cwiczenieTreningu.findUnique({ where: { id }, include: { trening: true } });
  if (!c || c.trening.uzytkownik_id !== userId) throw notFound("Nie znaleziono ćwiczenia treningu");
  if (c.trening.status !== "w_toku")
    throw conflict("trening_zakonczony", "Ten trening został już zakończony (np. na innym urządzeniu).", {
      status: c.trening.status,
    });
  return c;
}

export async function ownedSet(tx: Tx, userId: string, id: string) {
  const s = await tx.seria.findUnique({
    where: { id },
    include: { cwiczenie_treningu: { include: { trening: true } } },
  });
  if (!s || s.cwiczenie_treningu.trening.uzytkownik_id !== userId) throw notFound("Nie znaleziono serii");
  if (s.cwiczenie_treningu.trening.status !== "w_toku")
    throw conflict("trening_zakonczony", "Ten trening został już zakończony (np. na innym urządzeniu).");
  return s;
}

export async function touchWorkout(tx: Tx, id: string, device: string) {
  await tx.trening.update({ where: { id }, data: { wersja: { increment: 1 }, urzadzenie: device } });
}

/** Spójna numeracja po usunięciu/przestawieniu (dwa kroki, by nie łamać UNIQUE). */
export async function renumberSets(tx: Tx, exerciseId: string) {
  await tx.$executeRaw`UPDATE serie SET numer = numer + 1000 WHERE cwiczenie_treningu_id = ${exerciseId}::uuid`;
  await tx.$executeRaw`UPDATE serie s SET numer = x.rn FROM (SELECT id, row_number() OVER (ORDER BY numer, id) AS rn FROM serie WHERE cwiczenie_treningu_id = ${exerciseId}::uuid) x WHERE s.id = x.id`;
}
export async function renumberExercises(tx: Tx, workoutId: string, order?: string[]) {
  await tx.$executeRaw`UPDATE cwiczenia_treningu SET kolejnosc = kolejnosc + 1000 WHERE trening_id = ${workoutId}::uuid`;
  if (order && order.length) {
    const rows = await tx.cwiczenieTreningu.findMany({
      where: { trening_id: workoutId },
      orderBy: { kolejnosc: "asc" },
    });
    const known = order.filter((id) => rows.some((r) => r.id === id));
    const rest = rows.filter((r) => !known.includes(r.id)).map((r) => r.id);
    const final = [...known, ...rest];
    for (const [i, id] of final.entries())
      await tx.cwiczenieTreningu.update({ where: { id }, data: { kolejnosc: i + 1 } });
  } else {
    await tx.$executeRaw`UPDATE cwiczenia_treningu c SET kolejnosc = x.rn FROM (SELECT id, row_number() OVER (ORDER BY kolejnosc, id) AS rn FROM cwiczenia_treningu WHERE trening_id = ${workoutId}::uuid) x WHERE c.id = x.id`;
  }
}

export type SetIn = {
  typ?: "rozgrzewkowa" | "robocza";
  ciezar_kg?: number | null;
  powtorzenia?: number | null;
  czas_s?: number | null;
  wykonano?: string | null;
};

/** Walidacja wykonanej serii zależnie od typu pomiaru. */
export function validateDoneSet(s: SetIn, typ: TypPomiaru) {
  if (!s.wykonano) return;
  if (typ === "czas") {
    if (!s.czas_s || s.czas_s <= 0)
      throw new ApiError(400, "niepoprawne_dane", "Podaj czas wykonanej serii", { czas_s: "Wymagane" });
  } else {
    if (!s.powtorzenia || s.powtorzenia <= 0)
      throw new ApiError(400, "niepoprawne_dane", "Wykonana seria musi mieć dodatnią liczbę powtórzeń", {
        powtorzenia: "Wymagane",
      });
    if (typ === "ciezar_powtorzenia" && (s.ciezar_kg === null || s.ciezar_kg === undefined))
      throw new ApiError(400, "niepoprawne_dane", "Podaj ciężar wykonanej serii", { ciezar_kg: "Wymagane" });
  }
}

export function clampTime(iso: string, min?: Date): Date {
  const d = new Date(iso);
  const max = Date.now() + 5 * 60_000;
  if (d.getTime() > max) return new Date(max);
  if (min && d < min) return min;
  return d;
}
