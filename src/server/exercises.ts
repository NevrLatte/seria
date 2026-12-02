import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { searchKey } from "@/lib/text";
import { notFound } from "./errors";

const exerciseInclude = {
  sprzet: true,
  grupa_dominujaca: true,
  partie: { include: { partia: { include: { nadrzedna: true } } } },
} satisfies Prisma.CwiczenieInclude;

type ExerciseRow = Prisma.CwiczenieGetPayload<{ include: typeof exerciseInclude }>;

function serializeExercise(c: ExerciseRow) {
  const groupOf = (p: ExerciseRow["partie"][number]["partia"]) => p.nadrzedna?.nazwa ?? p.nazwa;
  const main = c.partie.filter((p) => p.rola === "glowna");
  return {
    id: c.id,
    nazwa: c.nazwa,
    slug: c.slug,
    typ_pomiaru: c.typ_pomiaru,
    poziom: c.poziom,
    tryb_obciazenia: c.tryb_obciazenia,
    jednostronne: c.jednostronne,
    sprzet: { id: c.sprzet.id, nazwa: c.sprzet.nazwa },
    grupa: c.grupa_dominujaca?.nazwa ?? (main[0] ? groupOf(main[0].partia) : null),
    grupa_id: c.grupa_dominujaca_id,
    partie: c.partie
      .map((p) => ({ id: p.partia.id, nazwa: p.partia.nazwa, rola: p.rola, grupa: groupOf(p.partia) }))
      .sort((a, b) =>
        a.rola === b.rola ? a.nazwa.localeCompare(b.nazwa, "pl") : a.rola === "glowna" ? -1 : 1,
      ),
    technika: c.technika
      ? c.technika
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
    media_url: c.media_url,
    status: c.status,
    autor_id: c.autor_id,
    powod_decyzji: c.powod_decyzji,
    utworzono: c.utworzono.toISOString(),
  };
}
export type ExerciseDTO = ReturnType<typeof serializeExercise>;

export interface ExerciseFilter {
  q?: string;
  grupa?: number;
  sprzet?: number;
  poziom?: "poczatkujacy" | "sredni" | "zaawansowany";
}

function exerciseWhere(f: ExerciseFilter): Prisma.CwiczenieWhereInput {
  const and: Prisma.CwiczenieWhereInput[] = [];
  if (f.q && f.q.trim()) {
    const words = searchKey(f.q).split(" ").filter(Boolean).slice(0, 5);
    for (const w of words) and.push({ nazwa_szukaj: { contains: w } });
  }
  if (f.grupa) {
    and.push({
      OR: [
        { grupa_dominujaca_id: f.grupa },
        {
          partie: {
            some: { rola: "glowna", OR: [{ partia_id: f.grupa }, { partia: { nadrzedna_id: f.grupa } }] },
          },
        },
      ],
    });
  }
  if (f.sprzet) and.push({ sprzet_id: f.sprzet });
  if (f.poziom) and.push({ poziom: f.poziom });
  return and.length ? { AND: and } : {};
}

export async function listCatalog(f: ExerciseFilter) {
  const [rows, total] = await Promise.all([
    prisma.cwiczenie.findMany({
      where: { status: "opublikowane", ...exerciseWhere(f) },
      include: exerciseInclude,
      orderBy: [{ utworzono: "asc" }, { nazwa: "asc" }],
      take: 500,
    }),
    prisma.cwiczenie.count({ where: { status: "opublikowane" } }),
  ]);
  return { items: rows.map(serializeExercise), total };
}

export async function dictionaries() {
  const [sprzet, partie] = await Promise.all([
    prisma.sprzet.findMany({ orderBy: { id: "asc" } }),
    prisma.partiaMiesni.findMany({ orderBy: [{ kolejnosc: "asc" }, { nazwa: "asc" }] }),
  ]);
  const grupy = partie.filter((p) => p.nadrzedna_id === null);
  return {
    sprzet: sprzet.map((s) => ({ id: s.id, nazwa: s.nazwa })),
    grupy: grupy.map((g) => ({
      id: g.id,
      nazwa: g.nazwa,
      miesnie: partie.filter((p) => p.nadrzedna_id === g.id).map((p) => ({ id: p.id, nazwa: p.nazwa })),
    })),
  };
}

/** Szczegóły ćwiczenia widoczne dla użytkownika: opublikowane, ukryte (jeśli występuje w jego historii) lub własna propozycja. */
export async function getExerciseForUser(userId: string, isAdmin: boolean, idOrSlug: string) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const c = await prisma.cwiczenie.findFirst({
    where: isUuid ? { id: idOrSlug } : { slug: idOrSlug },
    include: exerciseInclude,
  });
  if (!c) throw notFound("Nie znaleziono ćwiczenia");
  const visible =
    isAdmin ||
    c.status === "opublikowane" ||
    c.autor_id === userId ||
    (c.status === "ukryte" &&
      (await prisma.cwiczenieTreningu.count({
        where: { cwiczenie_id: c.id, trening: { uzytkownik_id: userId } },
      })) > 0);
  if (!visible) throw notFound("Nie znaleziono ćwiczenia");
  return serializeExercise(c);
}
