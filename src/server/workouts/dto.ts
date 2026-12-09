/** Serializacja treningu do DTO (bez obiektów Prisma) i statystyki sesji. */
import { Prisma } from "@prisma/client";
import { num } from "../http";
import {
  doneSetsCount,
  doneWorkingSetsCount,
  workoutDurationMs,
  workoutVolume,
  type TypPomiaru,
} from "@/lib/metrics";

export const workoutInclude = {
  cwiczenia: {
    orderBy: { kolejnosc: "asc" },
    include: {
      serie: { orderBy: { numer: "asc" } },
      cwiczenie: { select: { slug: true, status: true, jednostronne: true } },
    },
  },
} satisfies Prisma.TreningInclude;
type WorkoutRow = Prisma.TreningGetPayload<{ include: typeof workoutInclude }>;

export function serializeWorkout(t: WorkoutRow) {
  return {
    id: t.id,
    tytul: t.tytul,
    nazwa_planu: t.nazwa_planu,
    realizacja_id: t.realizacja_id,
    dzien_planu_id: t.dzien_planu_id,
    tydzien_realizacji: t.tydzien_realizacji,
    rozpoczeto: t.rozpoczeto.toISOString(),
    zakonczono: t.zakonczono?.toISOString() ?? null,
    status: t.status,
    notatki: t.notatki,
    wersja: t.wersja,
    zalicza_dzien: t.zalicza_dzien,
    cwiczenia: t.cwiczenia.map((c) => ({
      id: c.id,
      cwiczenie_id: c.cwiczenie_id,
      cwiczenie_planu_id: c.cwiczenie_planu_id,
      slug: c.cwiczenie.slug,
      jednostronne: c.cwiczenie.jednostronne,
      kolejnosc: c.kolejnosc,
      notatka: c.notatka,
      wersja: c.wersja,
      migawka: {
        nazwa_cwiczenia: c.nazwa_cwiczenia,
        typ_pomiaru: c.typ_pomiaru,
        tryb_obciazenia: c.tryb_obciazenia,
        cel_serie: c.cel_serie,
        cel_powtorzenia: c.cel_powtorzenia,
        cel_czas_s: c.cel_czas_s,
        cel_ciezar_kg: num(c.cel_ciezar_kg),
        cel_procent_1rm: num(c.cel_procent_1rm),
        cel_przerwa_s: c.cel_przerwa_s,
        podstawa_ciezaru: c.podstawa_ciezaru,
      },
      serie: c.serie.map(serializeSet),
    })),
  };
}
export type WorkoutDTO = ReturnType<typeof serializeWorkout>;

export function serializeSet(s: Prisma.SeriaGetPayload<object>) {
  return {
    id: s.id,
    numer: s.numer,
    typ: s.typ,
    ciezar_kg: num(s.ciezar_kg),
    powtorzenia: s.powtorzenia,
    czas_s: s.czas_s,
    rpe: num(s.rpe),
    wykonano: s.wykonano?.toISOString() ?? null,
    wersja: s.wersja,
  };
}

export function workoutStats(w: WorkoutDTO, now = Date.now()) {
  const ex = w.cwiczenia.map((c) => ({ typ_pomiaru: c.migawka.typ_pomiaru as TypPomiaru, serie: c.serie }));
  return {
    czas_ms: workoutDurationMs(w.rozpoczeto, w.zakonczono, now),
    objetosc: workoutVolume(ex),
    serie: doneSetsCount(ex),
    serie_robocze: doneWorkingSetsCount(ex),
    cwiczenia: w.cwiczenia.filter((c) => c.serie.some((s) => s.wykonano)).length,
  };
}
