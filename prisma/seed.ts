/**
 * Idempotentny seed dla środowiska dev/demo.
 *  - słowniki, ćwiczenia, szablony: upsert po nazwie/slugu,
 *  - konta demonstracyjne: tworzone tylko jeśli nie istnieją,
 *  - historia treningów: generowana przez te same usługi domenowe co aplikacja (synchronizacja → zakończenie),
 *    dzięki czemu rekordy, progresja i realizacja planu są wyliczone, a nie wpisane na sztywno.
 * Uruchomienie: npm run db:seed
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import {
  CWICZENIA,
  GRUPY,
  PROPOZYCJE,
  SPRZET,
  SZABLONY,
  type ExerciseSeed,
  type PlanSeed,
} from "./seed-data";
import { searchKey } from "../src/lib/text";
import { addDaysTz, addWeeksTz, dateOnlyUtc, dayKey, weekStart } from "../src/lib/time";
import type { PlanInput } from "../src/lib/validation";

const prisma = new PrismaClient();
const TZ = "Europe/Warsaw";

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW !== "1") {
  console.error(
    "Seed demonstracyjny jest zablokowany w produkcji (ustaw SEED_ALLOW=1 tylko dla instancji demo).",
  );
  process.exit(1);
}
const PASSWORD = process.env.SEED_DEMO_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8) {
  console.error("Ustaw SEED_DEMO_PASSWORD (min. 8 znaków) w pliku .env.");
  process.exit(1);
}

// deterministyczny generator pseudolosowy – powtarzalne dane demo
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261201);
const pick = <T>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];

async function dictionaries() {
  for (const nazwa of SPRZET) await prisma.sprzet.upsert({ where: { nazwa }, create: { nazwa }, update: {} });
  for (const [i, g] of GRUPY.entries()) {
    const grp = await prisma.partiaMiesni.upsert({
      where: { nazwa: g.nazwa },
      create: { nazwa: g.nazwa, kolejnosc: i + 1 },
      update: { kolejnosc: i + 1 },
    });
    for (const [j, m] of g.miesnie.entries())
      await prisma.partiaMiesni.upsert({
        where: { nazwa: m },
        create: { nazwa: m, nadrzedna_id: grp.id, kolejnosc: j + 1 },
        update: { nadrzedna_id: grp.id },
      });
  }
}

async function upsertExercise(
  e: ExerciseSeed,
  status: string,
  autorId: string | null,
  zatwierdzilId: string | null,
  powod?: string,
) {
  const sprzet = await prisma.sprzet.findUniqueOrThrow({ where: { nazwa: e.sprzet } });
  const grupa = await prisma.partiaMiesni.findUniqueOrThrow({ where: { nazwa: e.grupa } });
  const existing = await prisma.cwiczenie.findUnique({ where: { slug: e.slug } });
  if (existing) return existing;
  const muscles = await prisma.partiaMiesni.findMany({
    where: { nazwa: { in: [...e.glowne, ...e.pomocnicze] } },
  });
  const id = (n: string) => muscles.find((m) => m.nazwa === n)!.id;
  return prisma.cwiczenie.create({
    data: {
      nazwa: e.nazwa,
      nazwa_szukaj: searchKey(e.nazwa),
      slug: e.slug,
      typ_pomiaru: e.typ,
      poziom: e.poziom,
      sprzet_id: sprzet.id,
      tryb_obciazenia: e.tryb,
      jednostronne: !!e.jednostronne,
      grupa_dominujaca_id: grupa.id,
      technika: e.technika.join("\n"),
      status: status as "opublikowane",
      autor_id: autorId,
      zatwierdzil_id: zatwierdzilId,
      powod_decyzji: powod ?? null,
      decyzja_data: zatwierdzilId ? new Date() : null,
      partie: {
        create: [
          ...e.glowne.map((n) => ({ partia_id: id(n), rola: "glowna" as const })),
          ...e.pomocnicze.map((n) => ({ partia_id: id(n), rola: "pomocnicza" as const })),
        ],
      },
    },
  });
}

async function slugToId() {
  const rows = await prisma.cwiczenie.findMany({ select: { id: true, slug: true } });
  return new Map(rows.map((r) => [r.slug, r.id]));
}

function toPlanInput(
  p: PlanSeed,
  ids: Map<string, string>,
  overrides: { nazwa?: string; tygodnie?: number; kg?: Record<string, number> } = {},
): PlanInput {
  return {
    nazwa: overrides.nazwa ?? p.nazwa,
    opis: p.opis,
    cel: p.cel,
    poziom: p.poziom,
    liczba_tygodni: overrides.tygodnie ?? p.tygodnie,
    krok_progresji_kg: p.krok ?? null,
    szacowany_czas_min: p.czas,
    status: p.status ?? "opublikowany",
    dni: p.dni.map((d) => ({
      nazwa: d.nazwa,
      cwiczenia: d.cw.map((c) => ({
        cwiczenie_id: ids.get(c.slug)!,
        docelowe_serie: c.serie,
        docelowe_powtorzenia: c.powt ?? null,
        docelowy_ciezar_kg: overrides.kg?.[c.slug] ?? c.kg ?? null,
        procent_1rm: c.procent ?? null,
        docelowy_czas_s: c.czas ?? null,
        przerwa_s: c.przerwa,
        tygodnie: (c.tygodnie ?? []).map((w) => ({
          tydzien: w.tydzien,
          docelowe_serie: w.serie ?? null,
          docelowe_powtorzenia: w.powt ?? null,
          docelowy_ciezar_kg: w.kg ?? null,
          procent_1rm: w.procent ?? null,
          docelowy_czas_s: null,
          przerwa_s: null,
        })),
      })),
    })),
  };
}

async function ensureUser(
  email: string,
  nazwa: string,
  rola: "uzytkownik" | "admin",
  status: "aktywne" | "zablokowane" | "niepotwierdzone",
  cel: number,
  utworzono: Date,
) {
  const { hashPassword } = await import("../src/server/auth");
  const existing = await prisma.uzytkownik.findUnique({ where: { email } });
  if (existing) return { user: existing, created: false };
  const user = await prisma.uzytkownik.create({
    data: {
      email,
      nazwa_wyswietlana: nazwa,
      haslo_hash: await hashPassword(PASSWORD!),
      rola,
      status: status === "zablokowane" ? "aktywne" : status, // blokada nakładana po wygenerowaniu historii
      cel_tygodniowy: cel,
      email_zweryfikowano: status === "niepotwierdzone" ? null : utworzono,
      utworzono,
    },
  });
  return { user, created: true };
}

// ───────── Symulacja treningów (przez usługę synchronizacji) ─────────

interface SimExercise {
  cwiczenie_id: string;
  cwiczenie_planu_id: string | null;
  nazwa: string;
  typ: "ciezar_powtorzenia" | "powtorzenia" | "czas";
  tryb: "calkowity" | "para" | "masa_ciala";
  serie: number;
  powt: number | null;
  czas: number | null;
  kg: number | null;
  przerwa: number;
  podstawa?: string | null;
  procent?: number | null;
}

const lastKg = new Map<string, number>();

async function simulateWorkout(
  userId: string,
  opts: {
    start: Date;
    tytul: string;
    realizacja_id?: string | null;
    dzien_planu_id?: string | null;
    exercises: SimExercise[];
    success?: number;
    abandon?: boolean;
    singles?: number[];
  },
) {
  const { processMutations } = await import("../src/server/workouts");
  const ctx = { userId, device: "seed", tz: TZ };
  const id = randomUUID();
  let t = opts.start.getTime() + 4 * 60_000;
  const cwiczenia = opts.exercises.map((ex, i) => {
    const sets: Record<string, unknown>[] = [];
    let kg = ex.kg ?? lastKg.get(ex.cwiczenie_id) ?? null;
    if (ex.typ === "ciezar_powtorzenia" && kg === null) kg = 20;
    if (ex.tryb === "para" && kg !== null) kg = Math.round(kg / 2) * 2;
    const fail = rnd() > (opts.success ?? 0.8);
    // rozgrzewka przed pierwszym ćwiczeniem ze sztangą
    if (i === 0 && ex.typ === "ciezar_powtorzenia" && kg && kg >= 40) {
      for (const f of [0.5, 0.7]) {
        t += 90_000;
        sets.push({
          id: randomUUID(),
          numer: sets.length + 1,
          typ: "rozgrzewkowa",
          ciezar_kg: Math.round((kg * f) / 2.5) * 2.5,
          powtorzenia: 5,
          czas_s: null,
          rpe: null,
          wykonano: new Date(t).toISOString(),
        });
      }
    }
    const targetSets = opts.singles && i === 0 ? opts.singles.length : ex.serie;
    for (let s = 0; s < targetSets; s++) {
      t += (ex.czas ?? 40) * 1000 + ex.przerwa * 1000 + Math.floor(rnd() * 30_000);
      const last = s === targetSets - 1;
      let reps = ex.powt;
      if (reps !== null && fail && last) reps = Math.max(1, reps - (rnd() > 0.5 ? 1 : 2));
      if (ex.typ === "powtorzenia" && reps !== null)
        reps = Math.max(1, reps + (rnd() > 0.7 ? 1 : 0) - (fail && last ? 1 : 0));
      const czas = ex.czas !== null ? ex.czas + (rnd() > 0.6 ? 5 : 0) : null;
      const weight =
        opts.singles && i === 0
          ? opts.singles[s]
          : ex.typ === "ciezar_powtorzenia"
            ? kg
            : ex.tryb === "masa_ciala"
              ? null
              : kg;
      sets.push({
        id: randomUUID(),
        numer: sets.length + 1,
        typ: "robocza",
        ciezar_kg: weight,
        powtorzenia: opts.singles && i === 0 ? 1 : ex.typ === "czas" ? null : reps,
        czas_s: ex.typ === "czas" ? czas : null,
        rpe: last ? pick([7, 7.5, 8, 8.5, 9]) : rnd() > 0.6 ? pick([6, 6.5, 7]) : null,
        wykonano: new Date(t).toISOString(),
      });
    }
    if (kg !== null) lastKg.set(ex.cwiczenie_id, kg);
    return {
      id: randomUUID(),
      cwiczenie_id: ex.cwiczenie_id,
      cwiczenie_planu_id: ex.cwiczenie_planu_id,
      kolejnosc: i + 1,
      notatka: null,
      migawka: {
        nazwa_cwiczenia: ex.nazwa,
        typ_pomiaru: ex.typ,
        tryb_obciazenia: ex.tryb,
        cel_serie: ex.serie,
        cel_powtorzenia: ex.powt,
        cel_czas_s: ex.czas,
        cel_ciezar_kg: ex.kg,
        cel_procent_1rm: ex.procent ?? null,
        cel_przerwa_s: ex.przerwa,
        podstawa_ciezaru: ex.podstawa ?? null,
      },
      serie: sets,
    };
  });
  const end = new Date(t + 3 * 60_000);
  const now = new Date().toISOString();
  const res = await processMutations(ctx, [
    {
      client_mutation_id: randomUUID(),
      typ: "trening.start",
      czas: now,
      dane: {
        id,
        tytul: opts.tytul,
        realizacja_id: opts.realizacja_id ?? null,
        dzien_planu_id: opts.dzien_planu_id ?? null,
        rozpoczeto: opts.start.toISOString(),
        notatki: null,
        cwiczenia,
      },
    },
    {
      client_mutation_id: randomUUID(),
      typ: opts.abandon ? "trening.przerwij" : "trening.zakoncz",
      czas: now,
      dane: { id, zakonczono: end.toISOString() },
    },
  ]);
  for (const r of res)
    if (r.status !== "zastosowano") throw new Error(`Seed: mutacja odrzucona: ${JSON.stringify(r)}`);
  return id;
}

async function planDaySim(userId: string, dayIndex: number) {
  const { realizationOverview } = await import("../src/server/realization");
  const r = await realizationOverview(prisma, userId);
  if (!r) throw new Error("brak realizacji");
  const day = r.dni[dayIndex];
  return {
    realizacja_id: r.id,
    dzien_planu_id: day.id,
    tytul: day.nazwa,
    exercises: day.cwiczenia.map<SimExercise>((c) => ({
      cwiczenie_id: c.cwiczenie_id,
      cwiczenie_planu_id: c.cwiczenie_planu_id,
      nazwa: c.nazwa,
      typ: c.typ_pomiaru,
      tryb: c.tryb_obciazenia,
      serie: c.cel.serie,
      powt: c.cel.powtorzenia,
      czas: c.cel.czas_s,
      kg: c.cel.ciezar_kg,
      przerwa: c.cel.przerwa_s,
      podstawa: c.cel.podstawa,
      procent: c.cel.procent_1rm,
    })),
  };
}

function at(weekOffset: number, weekday: number, hour: number, minute: number) {
  const monday = addWeeksTz(weekStart(new Date(), TZ), weekOffset, TZ);
  const day = addDaysTz(monday, weekday, TZ);
  return new Date(day.getTime() + (hour * 60 + minute) * 60_000);
}

async function freeExercises(
  slugs: [string, number, number | string, number?][],
  ids: Map<string, string>,
): Promise<SimExercise[]> {
  const rows = await prisma.cwiczenie.findMany({ where: { slug: { in: slugs.map((s) => s[0]) } } });
  return slugs.map(([slug, serie, powt, kg]) => {
    const c = rows.find((r) => r.slug === slug)!;
    return {
      cwiczenie_id: ids.get(slug)!,
      cwiczenie_planu_id: null,
      nazwa: c.nazwa,
      typ: c.typ_pomiaru,
      tryb: c.tryb_obciazenia,
      serie,
      powt: typeof powt === "number" ? powt : null,
      czas: typeof powt === "string" ? parseInt(powt) : null,
      kg: kg ?? null,
      przerwa: 90,
    };
  });
}

async function main() {
  console.log("→ słowniki");
  await dictionaries();

  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * 86400_000);
  console.log("→ konta demonstracyjne");
  const ola = await ensureUser(
    process.env.SEED_ADMIN_EMAIL ?? "ola.nowak@przyklad.pl",
    "Ola Nowak",
    "admin",
    "aktywne",
    4,
    ago(180),
  );
  const marek = await ensureUser(
    "marek.w@przyklad.pl",
    "Marek Wiśniewski",
    "uzytkownik",
    "aktywne",
    3,
    ago(140),
  );
  const julia = await ensureUser(
    "julia.k@przyklad.pl",
    "Julia Kowalczyk",
    "uzytkownik",
    "aktywne",
    3,
    ago(90),
  );
  const tomasz = await ensureUser(
    "t.lewandowski@przyklad.pl",
    "Tomasz Lewandowski",
    "uzytkownik",
    "zablokowane",
    3,
    ago(102),
  );
  await ensureUser(
    "n.zielinska@przyklad.pl",
    "Natalia Zielińska",
    "uzytkownik",
    "niepotwierdzone",
    3,
    ago(21),
  );
  await ensureUser("nowy@przyklad.pl", "Nowe Konto", "uzytkownik", "aktywne", 3, ago(1));

  console.log("→ ćwiczenia");
  for (const e of CWICZENIA) await upsertExercise(e, "opublikowane", ola.user.id, ola.user.id);
  for (const p of PROPOZYCJE) {
    const autor = await prisma.uzytkownik.findUniqueOrThrow({ where: { email: p.autor } });
    await upsertExercise(p, p.status, autor.id, p.status === "odrzucone" ? ola.user.id : null, p.powod);
  }
  const ids = await slugToId();

  console.log("→ gotowe plany");
  const { createPlan, activatePlan } = await import("../src/server/plans");
  const templates = new Map<string, string>();
  for (const p of SZABLONY) {
    const ex = await prisma.plan.findFirst({ where: { szablon: true, nazwa: p.nazwa } });
    if (ex) {
      templates.set(p.nazwa, ex.id);
      continue;
    }
    const created = await createPlan(ola.user.id, toPlanInput(p, ids), { szablon: true });
    templates.set(p.nazwa, created.id);
  }
  const tpl = (n: string) => SZABLONY.find((s) => s.nazwa === n)!;

  // ───── Historia Oli (konto admina z danymi treningowymi, jak w makietach) ─────
  const olaHasHistory = (await prisma.trening.count({ where: { uzytkownik_id: ola.user.id } })) > 0;
  if (!olaHasHistory) {
    console.log("→ historia: Ola (ok. 20 tygodni)");
    const uid = ola.user.id;
    // Faza 1: Siła 5 × 5 (8 tygodni, własna kopia), tygodnie −19…−12
    const p55 = await createPlan(
      uid,
      toPlanInput(tpl("Siła 5 × 5"), ids, {
        tygodnie: 8,
        kg: {
          "przysiad-ze-sztanga": 95,
          "wyciskanie-sztangi-lezac": 70,
          "wioslowanie-sztanga-w-opadzie": 55,
          "wyciskanie-zolnierskie": 42.5,
          "martwy-ciag-klasyczny": 130,
        },
      }),
      { zrodloId: templates.get("Siła 5 × 5") },
    );
    await activatePlan(uid, p55.id, { zastap: false, tz: TZ });
    await prisma.realizacjaPlanu.updateMany({
      where: { plan_id: p55.id },
      data: { data_startu: dateOnlyUtc(dayKey(at(-19, 0, 0, 0), TZ)) },
    });
    for (let w = -19; w <= -12; w++) {
      for (const [i, wd] of [0, 2, 4].entries()) {
        const sim = await planDaySim(uid, i);
        await simulateWorkout(uid, {
          start: at(w, wd, 17, 20 + Math.floor(rnd() * 40)),
          ...sim,
          success: 0.75,
        });
      }
    }
    // Faza 2: treningi dowolne między planami, tygodnie −11…−6
    for (let w = -11; w <= -6; w++) {
      await simulateWorkout(uid, {
        start: at(w, 1, 18, 5),
        tytul: "Trening dowolny: Góra",
        exercises: await freeExercises(
          [
            ["wyciskanie-sztangi-lezac", 4, 6, 77.5 + (w + 11) * 1.25],
            ["podciaganie-nachwytem", 3, 7],
            ["wyciskanie-zolnierskie", 3, 8, 45],
            ["uginanie-ramion-ze-sztanga", 3, 10, 27.5],
          ],
          ids,
        ),
      });
      await simulateWorkout(uid, {
        start: at(w, 3, 17, 45),
        tytul: "Trening dowolny: Dół",
        exercises: await freeExercises(
          [
            ["przysiad-ze-sztanga", 4, 5, 105 + (w + 11) * 1.25],
            ["martwy-ciag-rumunski", 3, 8, 85],
            ["hip-thrust-ze-sztanga", 3, 10, 100],
            ["plank", 3, "40"],
          ],
          ids,
        ),
      });
      if (w === -8)
        await simulateWorkout(uid, {
          start: at(w, 5, 10, 30),
          tytul: "Trening dowolny: Martwy ciąg",
          abandon: true,
          exercises: await freeExercises([["martwy-ciag-klasyczny", 3, 3, 150]], ids),
        });
      else
        await simulateWorkout(uid, {
          start: at(w, 5, 10, 30),
          tytul: "Trening dowolny: Martwy ciąg",
          exercises: await freeExercises(
            [
              ["martwy-ciag-klasyczny", 3, 3, 145 + (w + 11) * 2.5],
              ["wioslowanie-sztanga-w-opadzie", 3, 8, 62.5],
              ["plank", 2, "45"],
            ],
            ids,
          ),
        });
    }
    // Faza 3: Góra / Dół — moja wersja (aktywna), tygodnie −5…0
    const pgd = await createPlan(
      uid,
      toPlanInput(tpl("Góra / Dół"), ids, {
        nazwa: "Góra / Dół — moja wersja",
        kg: {
          "wyciskanie-sztangi-lezac": 82.5,
          "wioslowanie-sztanga-w-opadzie": 62.5,
          "wyciskanie-zolnierskie": 47.5,
          "uginanie-ramion-ze-sztanga": 27.5,
          "przysiad-ze-sztanga": 112.5,
          "martwy-ciag-rumunski": 90,
          "wykroki-z-hantlami": 36,
          "prasa-do-nog": 160,
          "wyciskanie-hantli-na-skosie": 52,
          "wznosy-bokiem-z-hantlami": 16,
          "prostowanie-ramion-na-wyciagu": 22.5,
          "martwy-ciag-klasyczny": 150,
          "hip-thrust-ze-sztanga": 110,
        },
      }),
      { zrodloId: templates.get("Góra / Dół") },
    );
    await activatePlan(uid, pgd.id, { zastap: true, tz: TZ });
    await prisma.realizacjaPlanu.updateMany({
      where: { plan_id: pgd.id },
      data: { data_startu: dateOnlyUtc(dayKey(at(-5, 0, 0, 0), TZ)) },
    });
    for (let w = -5; w <= 0; w++) {
      const days =
        w === 0
          ? [[0, 0]]
          : [
              [0, 0],
              [1, 2],
              [2, 3],
              [3, 4],
            ];
      for (const [di, wd] of days) {
        if (at(w, wd, 17, 0) > now) continue;
        const sim = await planDaySim(uid, di);
        await simulateWorkout(uid, {
          start: at(w, wd, 17, 15 + Math.floor(rnd() * 40)),
          ...sim,
          success: 0.8,
        });
      }
      if (w === -4)
        await simulateWorkout(uid, {
          start: at(w, 5, 11, 0),
          tytul: "Test 1RM — przysiad",
          exercises: await freeExercises([["przysiad-ze-sztanga", 3, 1]], ids),
          singles: [130, 135, 140],
        });
    }
    // pozostałe plany Oli
    await createPlan(
      uid,
      { ...toPlanInput(tpl("Push / Pull / Legs"), ids, { nazwa: "PPL — zima" }), status: "szkic" },
      { zrodloId: templates.get("Push / Pull / Legs") },
    );
    await createPlan(
      uid,
      {
        ...toPlanInput(tpl("Hantle w domu"), ids, { nazwa: "Wyjazd — hantle" }),
        opis: "Własny plan na wyjazdy.",
      },
      {},
    );
    // pomiary ciała (opcjonalne, prywatne)
    for (let w = 12; w >= 0; w--) {
      const when = at(-w, 6, 8, 0);
      if (when.getTime() > Date.now()) continue; // bez pomiarów z przyszłości
      const d = dayKey(when, TZ);
      const masa = Math.round((79.6 - (12 - w) * 0.1 + (rnd() - 0.5) * 0.4) * 10) / 10;
      await prisma.pomiarCiala.upsert({
        where: { uzytkownik_id_data_pomiaru: { uzytkownik_id: uid, data_pomiaru: dateOnlyUtc(d) } },
        create: {
          uzytkownik_id: uid,
          data_pomiaru: dateOnlyUtc(d),
          masa_kg: masa,
          tkanka_tluszczowa_proc: w % 4 === 0 ? 22 - (12 - w) * 0.1 : null,
        },
        update: {},
      });
    }
  }

  // ───── Marek: aktywny FBW (3 tygodnie) ─────
  if ((await prisma.trening.count({ where: { uzytkownik_id: marek.user.id } })) === 0) {
    console.log("→ historia: Marek");
    const uid = marek.user.id;
    lastKg.clear();
    const fbw = await createPlan(
      uid,
      toPlanInput(tpl("FBW dla początkujących"), ids, {
        kg: {
          "przysiad-ze-sztanga": 60,
          "wyciskanie-sztangi-lezac": 50,
          "wioslowanie-sztanga-w-opadzie": 40,
          "martwy-ciag-rumunski": 50,
          "wyciskanie-zolnierskie": 30,
          "sciaganie-drazka-wyciagu": 40,
          "wykroki-z-hantlami": 20,
          "prasa-do-nog": 100,
          "wyciskanie-hantli-na-skosie": 28,
          "wioslowanie-hantlem-jednoracz": 18,
          "uginanie-ramion-ze-sztanga": 20,
        },
      }),
      { zrodloId: templates.get("FBW dla początkujących") },
    );
    await activatePlan(uid, fbw.id, { zastap: false, tz: TZ });
    await prisma.realizacjaPlanu.updateMany({
      where: { plan_id: fbw.id },
      data: { data_startu: dateOnlyUtc(dayKey(at(-3, 0, 0, 0), TZ)) },
    });
    for (let w = -3; w <= -1; w++)
      for (const [i, wd] of [0, 2, 4].entries()) {
        const sim = await planDaySim(uid, i);
        await simulateWorkout(uid, { start: at(w, wd, 19, 0), ...sim, success: 0.85 });
      }
  }

  // ───── Julia: kilka treningów dowolnych ─────
  if ((await prisma.trening.count({ where: { uzytkownik_id: julia.user.id } })) === 0) {
    console.log("→ historia: Julia");
    lastKg.clear();
    for (let w = -4; w <= -1; w++)
      await simulateWorkout(julia.user.id, {
        start: at(w, 2, 7, 0),
        tytul: "Poranny trening",
        exercises: await freeExercises(
          [
            ["przysiad-goblet", 3, 12, 16],
            ["pompki", 3, 10],
            ["wioslowanie-hantlem-jednoracz", 3, 10, 12],
            ["plank", 3, "30"],
          ],
          ids,
        ),
      });
  }

  // ───── Tomasz: historia, potem blokada ─────
  if ((await prisma.trening.count({ where: { uzytkownik_id: tomasz.user.id } })) === 0) {
    lastKg.clear();
    await simulateWorkout(tomasz.user.id, {
      start: at(-9, 1, 18, 0),
      tytul: "Klatka i plecy",
      exercises: await freeExercises(
        [
          ["wyciskanie-sztangi-lezac", 3, 8, 70],
          ["sciaganie-drazka-wyciagu", 3, 10, 55],
        ],
        ids,
      ),
    });
  }
  if (tomasz.created) {
    await prisma.uzytkownik.update({ where: { id: tomasz.user.id }, data: { status: "zablokowane" } });
    await prisma.dziennikZdarzen.create({
      data: {
        wykonawca_id: ola.user.id,
        akcja: "blokada_konta",
        typ_obiektu: "uzytkownik",
        obiekt_id: tomasz.user.id,
        dane: { powod: "Konto demonstracyjne – zablokowane" },
      },
    });
  }

  const counts = {
    uzytkownicy: await prisma.uzytkownik.count(),
    cwiczenia: await prisma.cwiczenie.count(),
    plany: await prisma.plan.count(),
    treningi: await prisma.trening.count(),
    serie: await prisma.seria.count(),
    rekordy: await prisma.rekord.count(),
  };
  console.log("✓ seed zakończony", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    const { prisma: appPrisma } = await import("../src/server/db");
    await appPrisma.$disconnect();
  });
