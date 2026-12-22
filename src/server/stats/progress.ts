/** Ekran postępów: wykres wybranego ćwiczenia, rekordy osobiste, serie na partie, pomiary ciała. */
import { prisma } from "../db";
import { notFound } from "../errors";
import { num } from "../http";
import { bestSet, isDone, setE1rm, type ChronoSet, type TypPomiaru } from "@/lib/metrics";
import { dayKey, rangeStart, weekStart, type RangeKey } from "@/lib/time";

interface UsedExercise {
  id: string;
  nazwa: string;
  typ_pomiaru: string;
  ostatnio: string;
}

interface PersonalRecord {
  cwiczenie: { id: string; nazwa: string; typ_pomiaru: string; tryb_obciazenia: string };
  jeden_rm: number | null;
  najlepsza: {
    ciezar_kg: number | null;
    powtorzenia: number | null;
    czas_s: number | null;
    wartosc: number;
    data: string;
  } | null;
  data: string;
}

const doneWorkingSet = { wykonano: { not: null }, typ: "robocza" } as const;

/** Ćwiczenia z ukończonych treningów użytkownika, od ostatnio wykonywanych. */
async function usedExercises(userId: string): Promise<UsedExercise[]> {
  const rows = await prisma.cwiczenieTreningu.findMany({
    where: {
      trening: { uzytkownik_id: userId, status: "ukonczony" },
      serie: { some: { wykonano: { not: null } } },
    },
    select: {
      cwiczenie_id: true,
      nazwa_cwiczenia: true,
      typ_pomiaru: true,
      trening: { select: { rozpoczeto: true } },
    },
    orderBy: { trening: { rozpoczeto: "desc" } },
  });
  const list: UsedExercise[] = [];
  for (const r of rows) {
    if (list.some((e) => e.id === r.cwiczenie_id)) continue;
    list.push({
      id: r.cwiczenie_id,
      nazwa: r.nazwa_cwiczenia,
      typ_pomiaru: r.typ_pomiaru,
      ostatnio: r.trening.rozpoczeto.toISOString(),
    });
  }
  return list;
}

/**
 * Wykres tygodniowy jednego ćwiczenia: najlepsza wartość w tygodniu
 * (e1RM dla ciężaru, powtórzenia albo czas). Tydzień bez treningu nie ma punktu (nie zero).
 */
async function exerciseChart(userId: string, ex: UsedExercise, from: Date, tz: string) {
  const typ = ex.typ_pomiaru as TypPomiaru;
  const sets = await prisma.seria.findMany({
    where: {
      ...doneWorkingSet,
      cwiczenie_treningu: {
        cwiczenie_id: ex.id,
        typ_pomiaru: typ,
        trening: { uzytkownik_id: userId, status: "ukonczony", rozpoczeto: { gte: from } },
      },
    },
    include: { cwiczenie_treningu: { select: { trening: { select: { rozpoczeto: true } } } } },
  });
  const chrono: (ChronoSet & { start: Date })[] = sets.map((s) => ({
    id: s.id,
    numer: s.numer,
    typ: s.typ,
    ciezar_kg: num(s.ciezar_kg),
    powtorzenia: s.powtorzenia,
    czas_s: s.czas_s,
    wykonano: s.wykonano,
    at: s.wykonano!,
    start: s.cwiczenie_treningu.trening.rozpoczeto,
  }));

  const byWeek = new Map<string, number>();
  for (const s of chrono) {
    const v =
      typ === "ciezar_powtorzenia" ? setE1rm(s, typ) : typ === "powtorzenia" ? s.powtorzenia : s.czas_s;
    if (v === null || v === undefined || !isDone(s)) continue;
    const wk = weekStart(s.start, tz).toISOString();
    byWeek.set(wk, Math.max(byWeek.get(wk) ?? 0, v));
  }
  const chart = [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tydzien, wartosc]) => ({ tydzien, wartosc }));

  return { typ, chart, best: bestSet(chrono, typ), workingSets: chrono.length };
}

/**
 * Rekordy osobiste wszystkich ćwiczeń (wszech czasów): 1RM i najlepsza seria.
 * Kolejność jak w `order` (ostatnio wykonywane najpierw).
 */
async function personalRecords(userId: string, order: UsedExercise[]) {
  const recs = await prisma.rekord.findMany({
    where: { uzytkownik_id: userId },
    include: {
      seria: true,
      cwiczenie: { select: { id: true, nazwa: true, typ_pomiaru: true, tryb_obciazenia: true } },
    },
  });
  const byExercise = new Map<string, PersonalRecord>();
  for (const r of recs) {
    const date = r.ustanowiono.toISOString();
    const e = byExercise.get(r.cwiczenie_id) ?? {
      cwiczenie: r.cwiczenie,
      jeden_rm: null,
      najlepsza: null,
      data: date,
    };
    const v = num(r.wartosc)!;
    if (r.typ === "jeden_rm") {
      if (e.jeden_rm === null || v > e.jeden_rm) e.jeden_rm = v;
    } else if (!e.najlepsza || v > e.najlepsza.wartosc) {
      e.najlepsza = {
        ciezar_kg: num(r.seria.ciezar_kg),
        powtorzenia: r.seria.powtorzenia,
        czas_s: r.seria.czas_s,
        wartosc: v,
        data: date,
      };
    }
    if (date > e.data) e.data = date;
    byExercise.set(r.cwiczenie_id, e);
  }
  const position = new Map(order.map((e, i) => [e.id, i]));
  return [...byExercise.values()].sort(
    (a, b) => (position.get(a.cwiczenie.id) ?? 999) - (position.get(b.cwiczenie.id) ?? 999),
  );
}

/** Liczba serii roboczych na grupę mięśni (grupa dominująca ćwiczenia) od daty `from`. */
async function setsPerMuscleGroup(userId: string, from: Date) {
  const sets = await prisma.seria.findMany({
    where: {
      ...doneWorkingSet,
      cwiczenie_treningu: {
        trening: { uzytkownik_id: userId, status: "ukonczony", rozpoczeto: { gte: from } },
      },
    },
    select: {
      cwiczenie_treningu: {
        select: { cwiczenie: { select: { grupa_dominujaca: { select: { nazwa: true, kolejnosc: true } } } } },
      },
    },
  });
  const perGroup = new Map<string, { nazwa: string; serie: number; kolejnosc: number }>();
  for (const s of sets) {
    const g = s.cwiczenie_treningu.cwiczenie.grupa_dominujaca;
    const name = g?.nazwa ?? "Inne";
    const cur = perGroup.get(name) ?? { nazwa: name, serie: 0, kolejnosc: g?.kolejnosc ?? 99 };
    cur.serie += 1;
    perGroup.set(name, cur);
  }
  return [...perGroup.values()].sort((a, b) => b.serie - a.serie || a.kolejnosc - b.kolejnosc);
}

/** Wszystkie pomiary ciała (rosnąco po dacie) oraz te z wybranego zakresu. */
async function bodyMeasurements(userId: string, from: Date, tz: string) {
  const rows = await prisma.pomiarCiala.findMany({
    where: { uzytkownik_id: userId },
    orderBy: { data_pomiaru: "asc" },
  });
  const all = rows.map((x) => ({
    id: x.id,
    data_pomiaru: x.data_pomiaru.toISOString().slice(0, 10),
    masa_kg: num(x.masa_kg)!,
    tkanka_tluszczowa_proc: num(x.tkanka_tluszczowa_proc),
  }));
  const fromKey = dayKey(from, tz);
  return { all, inRange: all.filter((x) => x.data_pomiaru >= fromKey) };
}

export async function progress(userId: string, tz: string, range: RangeKey, exerciseId?: string) {
  const now = new Date();
  const from = rangeStart(range, now, tz);
  const exercises = await usedExercises(userId);

  // domyślnie: ostatnio wykonywane ćwiczenie z ciężarem
  const selected = exerciseId
    ? exercises.find((e) => e.id === exerciseId)
    : (exercises.find((e) => e.typ_pomiaru === "ciezar_powtorzenia") ?? exercises[0]);
  if (exerciseId && !selected) {
    const ex = await prisma.cwiczenie.findUnique({ where: { id: exerciseId } });
    if (!ex) throw notFound("Nie znaleziono ćwiczenia");
  }

  const { typ, chart, best, workingSets } = selected
    ? await exerciseChart(userId, selected, from, tz)
    : { typ: "ciezar_powtorzenia" as TypPomiaru, chart: [], best: null, workingSets: 0 };
  const rekordy = await personalRecords(userId, exercises);
  const serieNaPartie = await setsPerMuscleGroup(userId, from);
  const pomiary = await bodyMeasurements(userId, from, tz);

  const weeks = Math.max(1, Math.round((now.getTime() - from.getTime()) / (7 * 86400_000)));
  const first = chart[0];
  const last = chart[chart.length - 1];
  const mFirst = pomiary.inRange[0];
  const mLast = pomiary.inRange[pomiary.inRange.length - 1];

  return {
    zakres: range,
    od: from.toISOString(),
    do: now.toISOString(),
    cwiczenia: exercises,
    wybrane: selected ?? null,
    typ_pomiaru: typ,
    wykres: chart,
    zmiana: chart.length >= 2 ? last.wartosc - first.wartosc : null,
    aktualny: last ? last.wartosc : null,
    najlepsza_seria: best ? { ...best, at: best.at.toISOString() } : null,
    serie_robocze: workingSets,
    serie_na_tydzien: workingSets / weeks,
    rekordy,
    serie_na_partie: serieNaPartie,
    pomiary: pomiary.inRange,
    ostatni_pomiar: pomiary.all[pomiary.all.length - 1] ?? null,
    zmiana_masy: pomiary.inRange.length >= 2 ? mLast.masa_kg - mFirst.masa_kg : null,
  };
}
