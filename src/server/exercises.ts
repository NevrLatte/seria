import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { searchKey, slugify } from "@/lib/text";
import { ApiError, conflict, notFound } from "./errors";
import { num } from "./http";
import { audit } from "./audit";
import type { z } from "zod";
import type { exerciseAdminSchema, exerciseProposalSchema } from "@/lib/validation";

export const exerciseInclude = {
  sprzet: true,
  grupa_dominujaca: true,
  partie: { include: { partia: { include: { nadrzedna: true } } } },
} satisfies Prisma.CwiczenieInclude;

type ExerciseRow = Prisma.CwiczenieGetPayload<{ include: typeof exerciseInclude }>;

export function serializeExercise(c: ExerciseRow) {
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

export function exerciseWhere(f: ExerciseFilter): Prisma.CwiczenieWhereInput {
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

async function validateMuscles(tx: Tx, ids: number[]) {
  const unique = [...new Set(ids)];
  const found = await tx.partiaMiesni.findMany({ where: { id: { in: unique } } });
  if (found.length !== unique.length) throw new ApiError(400, "niepoprawne_dane", "Nieznana partia mięśni");
  return found;
}

async function uniqueSlug(tx: Tx, base: string, excludeId?: string) {
  let slug = slugify(base);
  for (let i = 2; i < 100; i++) {
    const ex = await tx.cwiczenie.findFirst({
      where: { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    });
    if (!ex) return slug;
    slug = `${slugify(base)}-${i}`;
  }
  throw conflict("duplikat", "Nie udało się utworzyć unikalnego adresu ćwiczenia");
}

type ProposalInput = z.infer<typeof exerciseProposalSchema>;
type AdminInput = z.infer<typeof exerciseAdminSchema>;

async function assertNoDuplicateName(tx: Tx, nazwa: string, excludeId?: string) {
  const key = searchKey(nazwa);
  const dup = await tx.cwiczenie.findFirst({
    where: {
      nazwa_szukaj: key,
      status: { in: ["opublikowane", "ukryte", "oczekuje"] },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
  });
  if (dup)
    throw conflict(
      "duplikat",
      dup.status === "oczekuje"
        ? "Takie ćwiczenie zostało już zaproponowane i czeka na akceptację"
        : "Takie ćwiczenie już istnieje w bazie",
    );
}

async function writeExercise(
  tx: Tx,
  data: ProposalInput & {
    status: "szkic" | "oczekuje" | "opublikowane" | "ukryte";
    grupa_dominujaca_id?: number | null;
  },
  opts: { id?: string; autor_id?: string | null; zatwierdzil_id?: string | null },
) {
  const main = [...new Set(data.partie_glowne)];
  const aux = [...new Set(data.partie_pomocnicze)].filter((p) => !main.includes(p));
  const muscles = await validateMuscles(tx, [...main, ...aux]);
  const sprzet = await tx.sprzet.findUnique({ where: { id: data.sprzet_id } });
  if (!sprzet)
    throw new ApiError(400, "niepoprawne_dane", "Nieznany sprzęt", { sprzet_id: "Wybierz sprzęt z listy" });
  const firstMain = muscles.find((m) => m.id === main[0])!;
  const grupa = data.grupa_dominujaca_id ?? firstMain.nadrzedna_id ?? firstMain.id;
  const payload = {
    nazwa: data.nazwa,
    nazwa_szukaj: searchKey(data.nazwa),
    typ_pomiaru: data.typ_pomiaru,
    poziom: data.poziom,
    sprzet_id: data.sprzet_id,
    tryb_obciazenia: data.typ_pomiaru === "czas" ? ("masa_ciala" as const) : data.tryb_obciazenia,
    jednostronne: data.jednostronne,
    grupa_dominujaca_id: grupa,
    technika: data.technika?.trim() || null,
    media_url: data.media_url ?? null,
    status: data.status,
  };
  const partie = [
    ...main.map((id) => ({ partia_id: id, rola: "glowna" as const })),
    ...aux.map((id) => ({ partia_id: id, rola: "pomocnicza" as const })),
  ];
  if (opts.id) {
    await tx.cwiczeniePartia.deleteMany({ where: { cwiczenie_id: opts.id } });
    return tx.cwiczenie.update({
      where: { id: opts.id },
      data: {
        ...payload,
        ...(opts.zatwierdzil_id !== undefined ? { zatwierdzil_id: opts.zatwierdzil_id } : {}),
        partie: { create: partie },
      },
      include: exerciseInclude,
    });
  }
  return tx.cwiczenie.create({
    data: {
      ...payload,
      slug: await uniqueSlug(tx, data.nazwa),
      autor_id: opts.autor_id ?? null,
      zatwierdzil_id: opts.zatwierdzil_id ?? null,
      partie: { create: partie },
    },
    include: exerciseInclude,
  });
}

export async function proposeExercise(userId: string, d: ProposalInput) {
  return prisma.$transaction(async (tx) => {
    await assertNoDuplicateName(tx, d.nazwa);
    const c = await writeExercise(tx, { ...d, status: "oczekuje" }, { autor_id: userId });
    await audit(tx, {
      wykonawca_id: userId,
      akcja: "propozycja_cwiczenia",
      typ_obiektu: "cwiczenie",
      obiekt_id: c.id,
      dane: { nazwa: c.nazwa },
    });
    return serializeExercise(c);
  });
}

export async function myProposals(userId: string) {
  const rows = await prisma.cwiczenie.findMany({
    where: { autor_id: userId },
    include: exerciseInclude,
    orderBy: { utworzono: "desc" },
  });
  return rows.map(serializeExercise);
}

export async function adminCreateExercise(adminId: string, d: AdminInput) {
  return prisma.$transaction(async (tx) => {
    await assertNoDuplicateName(tx, d.nazwa);
    const status = d.status ?? "opublikowane";
    const c = await writeExercise(
      tx,
      { ...d, status },
      {
        autor_id: adminId,
        zatwierdzil_id: status === "opublikowane" ? adminId : null,
      },
    );
    await audit(tx, {
      wykonawca_id: adminId,
      akcja: "utworzenie_cwiczenia",
      typ_obiektu: "cwiczenie",
      obiekt_id: c.id,
      dane: { nazwa: c.nazwa, status },
    });
    return serializeExercise(c);
  });
}

export async function adminUpdateExercise(adminId: string, id: string, d: AdminInput) {
  return prisma.$transaction(async (tx) => {
    const prev = await tx.cwiczenie.findUnique({ where: { id } });
    if (!prev) throw notFound("Nie znaleziono ćwiczenia");
    await assertNoDuplicateName(tx, d.nazwa, id);
    const status = d.status ?? (prev.status === "odrzucone" ? "oczekuje" : prev.status);
    const c = await writeExercise(
      tx,
      { ...d, status },
      {
        id,
        zatwierdzil_id: status === "opublikowane" && prev.status !== "opublikowane" ? adminId : undefined,
      },
    );
    await audit(tx, {
      wykonawca_id: adminId,
      akcja: prev.status !== status ? `cwiczenie_status_${status}` : "edycja_cwiczenia",
      typ_obiektu: "cwiczenie",
      obiekt_id: id,
      dane: { nazwa: c.nazwa, poprzedni_status: prev.status, status },
    });
    return serializeExercise(c);
  });
}

export async function adminSetExerciseStatus(adminId: string, id: string, status: "opublikowane" | "ukryte") {
  return prisma.$transaction(async (tx) => {
    const prev = await tx.cwiczenie.findUnique({ where: { id }, include: { partie: true } });
    if (!prev) throw notFound("Nie znaleziono ćwiczenia");
    if (status === "opublikowane") await validateBeforePublish(tx, prev.id);
    const c = await tx.cwiczenie.update({
      where: { id },
      data: {
        status,
        ...(status === "opublikowane" && !prev.zatwierdzil_id
          ? { zatwierdzil_id: adminId, decyzja_data: new Date() }
          : {}),
      },
      include: exerciseInclude,
    });
    await audit(tx, {
      wykonawca_id: adminId,
      akcja: status === "ukryte" ? "ukrycie_cwiczenia" : "publikacja_cwiczenia",
      typ_obiektu: "cwiczenie",
      obiekt_id: id,
      dane: { nazwa: c.nazwa },
    });
    return serializeExercise(c);
  });
}

async function validateBeforePublish(tx: Tx, id: string) {
  const c = await tx.cwiczenie.findUniqueOrThrow({ where: { id }, include: { partie: true } });
  if (!c.partie.some((p) => p.rola === "glowna"))
    throw new ApiError(400, "niekompletne", "Przed publikacją ustaw co najmniej jedną partię główną");
  const dup = await tx.cwiczenie.findFirst({
    where: { nazwa_szukaj: c.nazwa_szukaj, status: { in: ["opublikowane", "ukryte"] }, NOT: { id } },
  });
  if (dup) throw conflict("duplikat", "Ćwiczenie o tej nazwie jest już opublikowane");
}

export async function decideProposal(
  adminId: string,
  id: string,
  decision: { decyzja: "akceptuj" } | { decyzja: "odrzuc"; powod: string },
) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.cwiczenie.findUnique({ where: { id } });
    if (!c) throw notFound("Nie znaleziono propozycji");
    if (c.status !== "oczekuje") throw conflict("zly_status", "Ta propozycja została już rozpatrzona");
    if (decision.decyzja === "akceptuj") {
      await validateBeforePublish(tx, id);
      await tx.cwiczenie.update({
        where: { id },
        data: {
          status: "opublikowane",
          zatwierdzil_id: adminId,
          decyzja_data: new Date(),
          powod_decyzji: null,
        },
      });
      await audit(tx, {
        wykonawca_id: adminId,
        akcja: "akceptacja_cwiczenia",
        typ_obiektu: "cwiczenie",
        obiekt_id: id,
        dane: { nazwa: c.nazwa, autor_id: c.autor_id },
      });
    } else {
      await tx.cwiczenie.update({
        where: { id },
        data: {
          status: "odrzucone",
          zatwierdzil_id: adminId,
          decyzja_data: new Date(),
          powod_decyzji: decision.powod,
        },
      });
      await audit(tx, {
        wykonawca_id: adminId,
        akcja: "odrzucenie_cwiczenia",
        typ_obiektu: "cwiczenie",
        obiekt_id: id,
        dane: { nazwa: c.nazwa, powod: decision.powod },
      });
    }
    return { ok: true };
  });
}

/** Rekordy i ostatnie wyniki użytkownika dla ćwiczenia (panel szczegółów). */
export async function exerciseUserStats(userId: string, exerciseId: string) {
  const recs = await prisma.rekord.findMany({
    where: { uzytkownik_id: userId, cwiczenie_id: exerciseId },
    include: { seria: true },
    orderBy: { wartosc: "desc" },
  });
  const best = (typ: string) => recs.find((r) => r.typ === typ);
  const b1 = best("jeden_rm");
  const be = best("e1rm");
  const bp = best("max_powtorzen");
  const bc = best("max_czas");
  const last = await prisma.cwiczenieTreningu.findFirst({
    where: { cwiczenie_id: exerciseId, trening: { uzytkownik_id: userId, status: "ukonczony" } },
    orderBy: { trening: { rozpoczeto: "desc" } },
    include: { serie: { orderBy: { numer: "asc" } }, trening: true },
  });
  const ser = (r: (typeof recs)[number] | undefined) =>
    r
      ? {
          wartosc: num(r.wartosc)!,
          ciezar_kg: num(r.seria.ciezar_kg),
          powtorzenia: r.seria.powtorzenia,
          czas_s: r.seria.czas_s,
          ustanowiono: r.ustanowiono.toISOString(),
        }
      : null;
  return {
    rekord_1rm: ser(b1),
    rekord_e1rm: ser(be),
    rekord_powtorzen: ser(bp),
    rekord_czasu: ser(bc),
    ostatni_trening: last
      ? {
          trening_id: last.trening_id,
          data: last.trening.rozpoczeto.toISOString(),
          serie: last.serie
            .filter((s) => s.wykonano)
            .map((s) => ({
              numer: s.numer,
              typ: s.typ,
              ciezar_kg: num(s.ciezar_kg),
              powtorzenia: s.powtorzenia,
              czas_s: s.czas_s,
            })),
        }
      : null,
  };
}
