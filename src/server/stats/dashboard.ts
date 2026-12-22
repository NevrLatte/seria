/** Pulpit: liczniki miesiąca i tygodnia, objętość tygodniowa, ostatnie treningi i rekordy. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { num } from "../http";
import { realizationOverview } from "../realization";
import { serializeWorkout, workoutInclude, workoutStats, type WorkoutDTO } from "../workouts";
import { workoutVolume, type TypPomiaru } from "@/lib/metrics";
import { addDaysTz, addMonthsTz, addWeeksTz, dayKey, monthStart, weekStart } from "@/lib/time";

async function completedWorkouts(
  userId: string,
  from: Date,
  to?: Date,
  extra: Prisma.TreningWhereInput = {},
) {
  const rows = await prisma.trening.findMany({
    where: {
      uzytkownik_id: userId,
      status: "ukonczony",
      rozpoczeto: { gte: from, ...(to ? { lt: to } : {}) },
      ...extra,
    },
    include: workoutInclude,
    orderBy: { rozpoczeto: "desc" },
  });
  return rows.map(serializeWorkout);
}

function volumeOf(w: WorkoutDTO) {
  return workoutVolume(
    w.cwiczenia.map((c) => ({ typ_pomiaru: c.migawka.typ_pomiaru as TypPomiaru, serie: c.serie })),
  );
}

/** Rekordy pogrupowane po serii (kilka typów z tej samej serii = jeden kafelek). */
async function groupedRecords(userId: string, since: Date | null, take: number) {
  const recs = await prisma.rekord.findMany({
    where: { uzytkownik_id: userId, ...(since ? { ustanowiono: { gte: since } } : {}) },
    include: {
      seria: true,
      cwiczenie: { select: { id: true, nazwa: true, slug: true, typ_pomiaru: true, tryb_obciazenia: true } },
    },
    orderBy: [{ ustanowiono: "desc" }, { id: "asc" }],
  });
  const groups = new Map<string, (typeof recs)[number][]>();
  for (const r of recs) {
    const g = groups.get(r.seria_id) ?? [];
    g.push(r);
    groups.set(r.seria_id, g);
  }
  const list = [...groups.values()].map((g) => {
    const r = g[0];
    return {
      seria_id: r.seria_id,
      cwiczenie: r.cwiczenie,
      typy: g.map((x) => x.typ),
      ciezar_kg: num(r.seria.ciezar_kg),
      powtorzenia: r.seria.powtorzenia,
      czas_s: r.seria.czas_s,
      e1rm: num(g.find((x) => x.typ === "e1rm")?.wartosc ?? null),
      ustanowiono: r.ustanowiono.toISOString(),
    };
  });
  return { liczba: list.length, items: list.slice(0, take) };
}

export async function dashboard(userId: string, tz: string, celTygodniowy: number) {
  const now = new Date();
  const mStart = monthStart(now, tz);
  const prevMStart = addMonthsTz(mStart, -1, tz);
  const elapsed = now.getTime() - mStart.getTime();
  const prevEnd = new Date(Math.min(prevMStart.getTime() + elapsed, mStart.getTime()));
  const wStart = weekStart(now, tz);
  const chartFrom = addWeeksTz(wStart, -7, tz);
  const since7 = new Date(now.getTime() - 7 * 86400_000);
  const from = new Date(Math.min(chartFrom.getTime(), prevMStart.getTime(), since7.getTime()));

  const workouts = await completedWorkouts(userId, from);
  const inRange = (w: WorkoutDTO, a: Date, b: Date) => {
    const t = new Date(w.rozpoczeto).getTime();
    return t >= a.getTime() && t < b.getTime();
  };
  const monthCount = workouts.filter((w) => inRange(w, mStart, now)).length;
  const prevCount = workouts.filter((w) => inRange(w, prevMStart, prevEnd)).length;
  const vol7 = workouts.filter((w) => inRange(w, since7, now)).reduce((a, w) => a + volumeOf(w), 0);
  const weekCount = workouts.filter((w) => inRange(w, wStart, addWeeksTz(wStart, 1, tz))).length;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const s = addWeeksTz(chartFrom, i, tz);
    const e = addWeeksTz(s, 1, tz);
    const ws = workouts.filter((w) => inRange(w, s, e));
    return {
      tydzien: s.toISOString(),
      koniec: addDaysTz(e, -1, tz).toISOString(),
      objetosc: ws.reduce((a, w) => a + volumeOf(w), 0),
      treningi: ws.length,
    };
  });

  const recent = await prisma.trening.findMany({
    where: { uzytkownik_id: userId, status: "ukonczony" },
    include: workoutInclude,
    orderBy: { rozpoczeto: "desc" },
    take: 4,
  });
  const recentIds = recent.map((r) => r.id);
  const prWorkouts = new Set(
    (
      await prisma.rekord.findMany({
        where: { seria: { cwiczenie_treningu: { trening_id: { in: recentIds } } } },
        select: { seria: { select: { cwiczenie_treningu: { select: { trening_id: true } } } } },
      })
    ).map((r) => r.seria.cwiczenie_treningu.trening_id),
  );
  const records30 = await groupedRecords(userId, new Date(now.getTime() - 30 * 86400_000), 1);
  const lastRecords = await groupedRecords(userId, null, 3);

  const realizacja = await realizationOverview(prisma, userId);
  const active = await prisma.trening.findFirst({
    where: { uzytkownik_id: userId, status: "w_toku" },
    select: { id: true, tytul: true, rozpoczeto: true },
  });
  const plans = await prisma.plan.count({
    where: { wlasciciel_id: userId, status: { not: "zarchiwizowany" } },
  });

  return {
    teraz: now.toISOString(),
    treningi_miesiac: monthCount,
    treningi_poprzedni_okres: prevCount,
    miesiac_indeks: Number(dayKey(now, tz).slice(5, 7)) - 1,
    objetosc_7d: vol7,
    cel_tygodnia: { wykonane: weekCount, cel: celTygodniowy },
    rekordy_30d: { liczba: records30.liczba, ostatni: records30.items[0] ?? null },
    objetosc_tygodniowa: weeks,
    ostatnie_treningi: recent.map((r) => {
      const w = serializeWorkout(r);
      const st = workoutStats(w);
      return {
        id: w.id,
        tytul: w.tytul,
        rozpoczeto: w.rozpoczeto,
        czas_ms: st.czas_ms,
        objetosc: st.objetosc,
        pr: prWorkouts.has(w.id),
      };
    }),
    ostatnie_rekordy: lastRecords.items,
    realizacja,
    aktywny_trening: active
      ? { id: active.id, tytul: active.tytul, rozpoczeto: active.rozpoczeto.toISOString() }
      : null,
    liczba_planow: plans,
  };
}
