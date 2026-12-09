/**
 * Idempotentny seed dla środowiska dev/demo.
 *  - słowniki, ćwiczenia, szablony: upsert po nazwie/slugu,
 *  - konta demonstracyjne: tworzone tylko jeśli nie istnieją,
 *  - plany demonstracyjne: kopie gotowych planów, aktywowane przez te same usługi domenowe co aplikacja.
 * Uruchomienie: npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import { CWICZENIA, GRUPY, SPRZET, SZABLONY, type ExerciseSeed, type PlanSeed } from "./seed-data";
import { searchKey } from "../src/lib/text";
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
      status: status === "zablokowane" ? "aktywne" : status, // blokada nakładana na końcu seeda
      cel_tygodniowy: cel,
      email_zweryfikowano: status === "niepotwierdzone" ? null : utworzono,
      utworzono,
    },
  });
  return { user, created: true };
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
  await ensureUser("julia.k@przyklad.pl", "Julia Kowalczyk", "uzytkownik", "aktywne", 3, ago(90));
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

  // ───── Plany demonstracyjne: aktywny plan Oli i Marka ─────
  if ((await prisma.plan.count({ where: { wlasciciel_id: ola.user.id } })) === 0) {
    console.log("→ plany: Ola");
    const uid = ola.user.id;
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
  }

  if ((await prisma.plan.count({ where: { wlasciciel_id: marek.user.id } })) === 0) {
    console.log("→ plany: Marek");
    const uid = marek.user.id;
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
