/**
 * Idempotentny seed dla środowiska dev/demo.
 *  - słowniki i ćwiczenia: upsert po nazwie/slugu,
 *  - konta demonstracyjne: tworzone tylko jeśli nie istnieją,
 * Uruchomienie: npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import { CWICZENIA, GRUPY, SPRZET, type ExerciseSeed } from "./seed-data";
import { searchKey } from "../src/lib/text";

const prisma = new PrismaClient();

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
  await ensureUser("marek.w@przyklad.pl", "Marek Wiśniewski", "uzytkownik", "aktywne", 3, ago(140));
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
