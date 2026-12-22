import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db";
import { createPlan } from "@/server/plans";
import { processMutations } from "@/server/workouts";
import type { PlanInput } from "@/lib/validation";

export { prisma };

export async function makeUser(prefix: string, extra: { rola?: "uzytkownik" | "admin" } = {}) {
  const u = await prisma.uzytkownik.create({
    data: {
      email: `${prefix.toLowerCase()}-${randomUUID().slice(0, 8)}@przyklad.pl`,
      nazwa_wyswietlana: `Test ${prefix}`,
      haslo_hash: "nieuzywany-w-testach",
      status: "aktywne",
      rola: extra.rola ?? "uzytkownik",
      email_zweryfikowano: new Date(),
    },
  });
  return { id: u.id, ctx: { userId: u.id, device: "test-urzadzenie", tz: "Europe/Warsaw" } };
}

export async function strengthExercises(n: number) {
  return prisma.cwiczenie.findMany({
    where: { status: "opublikowane", typ_pomiaru: "ciezar_powtorzenia", tryb_obciazenia: "calkowity" },
    orderBy: { nazwa: "asc" },
    take: n,
  });
}

/** Plan: 2 dni × 1 ćwiczenie siłowe 3 × 5, progresja 2,5 kg, 2 tygodnie. */
export async function makePlan(userId: string, opts: { krok?: number | null; tygodnie?: number } = {}) {
  const [a, b] = await strengthExercises(2);
  const ex = (id: string, kg: number) => ({
    cwiczenie_id: id,
    docelowe_serie: 3,
    docelowe_powtorzenia: 5,
    docelowy_ciezar_kg: kg,
    procent_1rm: null,
    docelowy_czas_s: null,
    przerwa_s: 120,
    tygodnie: [],
  });
  const input: PlanInput = {
    nazwa: "Plan testowy",
    opis: null,
    cel: "sila",
    poziom: "poczatkujacy",
    liczba_tygodni: opts.tygodnie ?? 2,
    krok_progresji_kg: opts.krok === undefined ? 2.5 : opts.krok,
    szacowany_czas_min: 45,
    status: "opublikowany",
    dni: [
      { nazwa: "Dzień A", cwiczenia: [ex(a.id, 60)] },
      { nazwa: "Dzień B", cwiczenia: [ex(b.id, 80)] },
    ],
  };
  return createPlan(userId, input);
}

type Plan = Awaited<ReturnType<typeof makePlan>>;

let seq = 0;
export const mutation = <T extends string>(typ: T, dane: unknown, cmid = randomUUID()) => ({
  client_mutation_id: cmid,
  typ,
  czas: new Date().toISOString(),
  dane,
});

/** Mutacja trening.start dla dnia planu (lub luźnego treningu), z serią wartości reps per seria. */
export function startForDay(
  plan: Plan | null,
  dayIdx: number,
  realizacjaId: string | null,
  reps: (number | null)[],
  kg?: number,
  exerciseId?: string,
) {
  const workoutId = randomUUID();
  const day = plan?.dni[dayIdx];
  const cp = day?.cwiczenia[0];
  const weight = kg ?? cp?.docelowy_ciezar_kg ?? 50;
  const exId = randomUUID();
  const now = Date.now() - 3600_000 + ++seq * 1000;
  const sets = reps.map((r, i) => ({
    id: randomUUID(),
    numer: i + 1,
    typ: "robocza" as const,
    ciezar_kg: weight,
    powtorzenia: r ?? 5,
    czas_s: null,
    wykonano: r === null ? null : new Date(now + (i + 1) * 60_000).toISOString(),
  }));
  const m = mutation("trening.start", {
    id: workoutId,
    tytul: day?.nazwa ?? "Trening luźny",
    realizacja_id: realizacjaId,
    dzien_planu_id: day?.id ?? null,
    rozpoczeto: new Date(now).toISOString(),
    cwiczenia: [
      {
        id: exId,
        cwiczenie_id: exerciseId ?? cp!.cwiczenie_id,
        cwiczenie_planu_id: cp?.id ?? null,
        kolejnosc: 1,
        migawka: {
          nazwa_cwiczenia: "x",
          typ_pomiaru: "ciezar_powtorzenia",
          tryb_obciazenia: "calkowity",
          cel_serie: cp?.docelowe_serie ?? null,
          cel_powtorzenia: cp?.docelowe_powtorzenia ?? null,
          cel_czas_s: null,
          cel_ciezar_kg: cp ? weight : null,
          cel_procent_1rm: null,
          cel_przerwa_s: 120,
          podstawa_ciezaru: null,
        },
        serie: sets,
      },
    ],
  });
  return {
    m,
    workoutId,
    exId,
    setIds: sets.map((s) => s.id),
    finish: () =>
      mutation("trening.zakoncz", { id: workoutId, zakonczono: new Date(now + 30 * 60_000).toISOString() }),
  };
}

export { processMutations };
