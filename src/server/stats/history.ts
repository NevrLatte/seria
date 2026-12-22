/** Historia treningów: filtry, lista stronicowana, kalendarz miesiąca, plany z historii. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { num } from "../http";
import { serializeWorkout, workoutInclude, workoutStats } from "../workouts";
import { addDaysTz, addMonthsTz, dayKey, fromDayKey } from "@/lib/time";

export interface HistoryFilter {
  plan?: string; // uuid planu | "dowolne"
  od?: string; // YYYY-MM-DD
  do?: string; // YYYY-MM-DD (włącznie)
  status?: "ukonczony" | "przerwany" | "wszystkie";
  dzien?: string; // YYYY-MM-DD
  strona?: number;
}

export function historyWhere(userId: string, f: HistoryFilter, tz: string): Prisma.TreningWhereInput {
  const where: Prisma.TreningWhereInput = { uzytkownik_id: userId };
  const st = f.status ?? "ukonczony";
  where.status = st === "wszystkie" ? { in: ["ukonczony", "przerwany"] } : st;
  if (f.plan === "dowolne") where.realizacja_id = null;
  else if (f.plan) where.realizacja = { plan_id: f.plan };
  const range: Prisma.DateTimeFilter = {};
  if (f.dzien) {
    range.gte = fromDayKey(f.dzien, tz);
    range.lt = addDaysTz(fromDayKey(f.dzien, tz), 1, tz);
  } else {
    if (f.od) range.gte = fromDayKey(f.od, tz);
    if (f.do) range.lt = addDaysTz(fromDayKey(f.do, tz), 1, tz);
  }
  if (Object.keys(range).length) where.rozpoczeto = range;
  return where;
}

export const HISTORY_PAGE = 20;

export async function historyList(userId: string, tz: string, f: HistoryFilter) {
  const where = historyWhere(userId, f, tz);
  const page = Math.max(1, f.strona ?? 1);
  const [rows, total, first] = await Promise.all([
    prisma.trening.findMany({
      where,
      include: workoutInclude,
      orderBy: [{ rozpoczeto: "desc" }, { id: "asc" }],
      skip: (page - 1) * HISTORY_PAGE,
      take: HISTORY_PAGE,
    }),
    prisma.trening.count({ where }),
    prisma.trening.findFirst({
      where: { uzytkownik_id: userId, status: "ukonczony" },
      orderBy: { rozpoczeto: "asc" },
      select: { rozpoczeto: true },
    }),
  ]);
  const ids = rows.map((r) => r.id);
  const recs = await prisma.rekord.findMany({
    where: { seria: { cwiczenie_treningu: { trening_id: { in: ids } } } },
    include: {
      seria: {
        include: {
          cwiczenie_treningu: { select: { trening_id: true, nazwa_cwiczenia: true, tryb_obciazenia: true } },
        },
      },
    },
    orderBy: { wartosc: "desc" },
  });
  return {
    total,
    strona: page,
    stron: Math.max(1, Math.ceil(total / HISTORY_PAGE)),
    pierwszy_trening: first?.rozpoczeto.toISOString() ?? null,
    items: rows.map((r) => {
      const w = serializeWorkout(r);
      const st = workoutStats(w);
      const pr = recs.find((x) => x.seria.cwiczenie_treningu.trening_id === w.id);
      return {
        id: w.id,
        tytul: w.tytul,
        nazwa_planu: w.nazwa_planu,
        status: w.status,
        rozpoczeto: w.rozpoczeto,
        zakonczono: w.zakonczono,
        ...st,
        pr: pr
          ? {
              cwiczenie: pr.seria.cwiczenie_treningu.nazwa_cwiczenia,
              tryb_obciazenia: pr.seria.cwiczenie_treningu.tryb_obciazenia,
              ciezar_kg: num(pr.seria.ciezar_kg),
              powtorzenia: pr.seria.powtorzenia,
              czas_s: pr.seria.czas_s,
            }
          : null,
      };
    }),
  };
}

export async function historyCalendar(userId: string, tz: string, monthKey: string) {
  const start = fromDayKey(`${monthKey}-01`, tz);
  const end = addMonthsTz(start, 1, tz);
  const rows = await prisma.trening.findMany({
    where: { uzytkownik_id: userId, status: "ukonczony", rozpoczeto: { gte: start, lt: end } },
    select: { rozpoczeto: true, zakonczono: true },
  });
  const days = [...new Set(rows.map((r) => dayKey(r.rozpoczeto, tz)))].sort();
  const czas = rows.reduce(
    (a, r) => a + (r.zakonczono ? r.zakonczono.getTime() - r.rozpoczeto.getTime() : 0),
    0,
  );
  return { miesiac: monthKey, dni: days, treningi: rows.length, czas_ms: czas };
}

export async function historyPlans(userId: string) {
  const plans = await prisma.plan.findMany({
    where: { realizacje: { some: { uzytkownik_id: userId, treningi: { some: {} } } } },
    select: { id: true, nazwa: true },
    orderBy: { nazwa: "asc" },
  });
  return plans;
}
