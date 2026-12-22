import type { Prisma, RolaUzytkownika, StatusKonta } from "@prisma/client";
import { prisma } from "./db";
import { ApiError, conflict, notFound } from "./errors";
import { audit } from "./audit";
import { hashPassword, newToken, revokeAllSessions } from "./auth";
import { exerciseInclude, exerciseWhere, serializeExercise } from "./exercises";
import { addWeeksTz, weekStart } from "@/lib/time";

export async function adminStats(tz: string) {
  const now = new Date();
  const wStart = weekStart(now, tz);
  const since30 = new Date(now.getTime() - 30 * 86400_000);
  const [users, usersWeek, active, published, pending, templates, drafts] = await Promise.all([
    prisma.uzytkownik.count(),
    prisma.uzytkownik.count({ where: { utworzono: { gte: wStart } } }),
    prisma.uzytkownik.count({
      where: { treningi: { some: { status: "ukonczony", rozpoczeto: { gte: since30 } } } },
    }),
    prisma.cwiczenie.count({ where: { status: "opublikowane" } }),
    prisma.cwiczenie.count({ where: { status: "oczekuje" } }),
    prisma.plan.count({ where: { szablon: true, status: "opublikowany" } }),
    prisma.plan.count({ where: { szablon: true, status: "szkic" } }),
  ]);
  return {
    konta: users,
    konta_tydzien: usersWeek,
    aktywni_30d: active,
    cwiczenia_opublikowane: published,
    propozycje_oczekujace: pending,
    szablony_opublikowane: templates,
    szablony_szkice: drafts,
    od_tygodnia: wStart.toISOString(),
    nastepny_tydzien: addWeeksTz(wStart, 1, tz).toISOString(),
  };
}

const PAGE = 10;

export async function listUsers(f: {
  q?: string;
  rola?: RolaUzytkownika;
  status?: StatusKonta;
  strona?: number;
}) {
  const where: Prisma.UzytkownikWhereInput = {};
  if (f.q?.trim()) {
    const q = f.q.trim();
    where.OR = [
      { nazwa_wyswietlana: { contains: q, mode: "insensitive" } },
      { email: { contains: q.toLowerCase() } },
    ];
  }
  if (f.rola) where.rola = f.rola;
  if (f.status) where.status = f.status;
  const page = Math.max(1, f.strona ?? 1);
  const [rows, total] = await Promise.all([
    prisma.uzytkownik.findMany({
      where,
      orderBy: [{ utworzono: "asc" }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        nazwa_wyswietlana: true,
        email: true,
        rola: true,
        status: true,
        cel_tygodniowy: true,
        utworzono: true,
        ostatnie_logowanie: true,
        treningi: {
          where: { status: "ukonczony" },
          orderBy: { rozpoczeto: "desc" },
          take: 1,
          select: { rozpoczeto: true },
        },
      },
    }),
    prisma.uzytkownik.count({ where }),
  ]);
  return {
    total,
    strona: page,
    rozmiar: PAGE,
    items: rows.map((u) => ({
      id: u.id,
      nazwa_wyswietlana: u.nazwa_wyswietlana,
      email: u.email,
      rola: u.rola,
      status: u.status,
      cel_tygodniowy: u.cel_tygodniowy,
      utworzono: u.utworzono.toISOString(),
      ostatnie_logowanie: u.ostatnie_logowanie?.toISOString() ?? null,
      ostatni_trening: u.treningi[0]?.rozpoczeto.toISOString() ?? null,
    })),
  };
}

async function assertNotLastAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
  next: { rola?: string; status?: string },
) {
  const u = await tx.uzytkownik.findUniqueOrThrow({ where: { id: userId } });
  const losesAdmin =
    u.rola === "admin" &&
    u.status === "aktywne" &&
    ((next.rola && next.rola !== "admin") || (next.status && next.status !== "aktywne"));
  if (!losesAdmin) return;
  // blokada wiersza administratorów chroni przed równoległym odebraniem uprawnień
  const admins = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM uzytkownicy WHERE rola = 'admin' AND status = 'aktywne' FOR UPDATE`;
  if (admins.length <= 1)
    throw conflict("ostatni_admin", "Nie można odebrać uprawnień ostatniemu aktywnemu administratorowi");
}

export async function adminCreateUser(
  adminId: string,
  d: {
    nazwa_wyswietlana: string;
    email: string;
    rola: RolaUzytkownika;
    status: StatusKonta;
    cel_tygodniowy?: number;
    haslo?: string;
  },
) {
  if (!d.haslo) throw new ApiError(400, "niepoprawne_dane", "Podaj hasło początkowe", { haslo: "Wymagane" });
  return prisma.$transaction(async (tx) => {
    const exists = await tx.uzytkownik.findUnique({ where: { email: d.email } });
    if (exists) throw conflict("duplikat", "Konto z tym adresem już istnieje", undefined);
    const u = await tx.uzytkownik.create({
      data: {
        nazwa_wyswietlana: d.nazwa_wyswietlana,
        email: d.email,
        rola: d.rola,
        status: d.status,
        cel_tygodniowy: d.cel_tygodniowy ?? 3,
        haslo_hash: await hashPassword(d.haslo!),
        email_zweryfikowano: d.status === "aktywne" ? new Date() : null,
      },
    });
    await audit(tx, {
      wykonawca_id: adminId,
      akcja: "utworzenie_konta",
      typ_obiektu: "uzytkownik",
      obiekt_id: u.id,
      dane: { email: u.email, rola: u.rola, status: u.status },
    });
    return { id: u.id };
  });
}

export async function adminUpdateUser(
  adminId: string,
  id: string,
  d: Partial<{
    nazwa_wyswietlana: string;
    email: string;
    rola: RolaUzytkownika;
    status: StatusKonta;
    cel_tygodniowy: number;
  }>,
) {
  const result = await prisma.$transaction(async (tx) => {
    const u = await tx.uzytkownik.findUnique({ where: { id } });
    if (!u) throw notFound("Nie znaleziono użytkownika");
    await assertNotLastAdmin(tx, id, d);
    if (d.email && d.email !== u.email) {
      const exists = await tx.uzytkownik.findUnique({ where: { email: d.email } });
      if (exists) throw conflict("duplikat", "Konto z tym adresem już istnieje");
    }
    const upd = await tx.uzytkownik.update({ where: { id }, data: d });
    const changes: Record<string, { z: unknown; na: unknown }> = {};
    for (const k of Object.keys(d) as (keyof typeof d)[])
      if (u[k] !== upd[k]) changes[k] = { z: u[k], na: upd[k] };
    let akcja = "edycja_konta";
    if (changes.status?.na === "zablokowane") akcja = "blokada_konta";
    else if (changes.status && u.status === "zablokowane") akcja = "odblokowanie_konta";
    else if (changes.rola) akcja = "zmiana_roli";
    await audit(tx, {
      wykonawca_id: adminId,
      akcja,
      typ_obiektu: "uzytkownik",
      obiekt_id: id,
      dane: changes,
    });
    return upd;
  });
  // blokada / zmiana statusu: natychmiastowe unieważnienie sesji (kolejne zapisy serwera odrzucone)
  if (result.status !== "aktywne") await revokeAllSessions(id);
  return { ok: true };
}

/** Wymuszenie resetu hasła przez admina – generuje losowe hasło niejawne i unieważnia sesje (użytkownik użyje „Nie pamiętasz hasła?”). */
export async function adminForceReset(adminId: string, id: string) {
  await prisma.$transaction(async (tx) => {
    const u = await tx.uzytkownik.findUnique({ where: { id } });
    if (!u) throw notFound("Nie znaleziono użytkownika");
    await tx.uzytkownik.update({ where: { id }, data: { haslo_hash: await hashPassword(newToken()) } });
    await audit(tx, {
      wykonawca_id: adminId,
      akcja: "wymuszenie_resetu_hasla",
      typ_obiektu: "uzytkownik",
      obiekt_id: id,
    });
  });
  await revokeAllSessions(id);
  return { ok: true };
}

export async function adminExercises(f: { q?: string; status?: string; grupa?: number; sprzet?: number }) {
  const rows = await prisma.cwiczenie.findMany({
    where: {
      ...exerciseWhere({ q: f.q, grupa: f.grupa, sprzet: f.sprzet }),
      ...(f.status ? { status: f.status as "opublikowane" } : {}),
    },
    include: { ...exerciseInclude, autor: { select: { nazwa_wyswietlana: true } } },
    orderBy: [{ status: "asc" }, { nazwa: "asc" }],
    take: 500,
  });
  return rows.map((r) => ({ ...serializeExercise(r), autor: r.autor?.nazwa_wyswietlana ?? null }));
}

export async function adminTemplates() {
  const rows = await prisma.plan.findMany({
    where: { szablon: true },
    include: {
      dni: { where: { zarchiwizowano: null }, select: { id: true } },
      _count: { select: { kopie: true } },
    },
    orderBy: [{ status: "asc" }, { utworzono: "asc" }],
  });
  return rows.map((p) => ({
    id: p.id,
    nazwa: p.nazwa,
    cel: p.cel,
    poziom: p.poziom,
    status: p.status,
    liczba_tygodni: p.liczba_tygodni,
    dni_w_tygodniu: p.dni.length,
    kopie: p._count.kopie,
    zmieniono: p.zmieniono.toISOString(),
  }));
}

export async function auditLog(f: { strona?: number; akcja?: string }) {
  const page = Math.max(1, f.strona ?? 1);
  const where: Prisma.DziennikZdarzenWhereInput = f.akcja ? { akcja: f.akcja } : {};
  const [rows, total] = await Promise.all([
    prisma.dziennikZdarzen.findMany({
      where,
      include: { wykonawca: { select: { nazwa_wyswietlana: true, email: true } } },
      orderBy: { utworzono: "desc" },
      skip: (page - 1) * 25,
      take: 25,
    }),
    prisma.dziennikZdarzen.count({ where }),
  ]);
  return {
    total,
    strona: page,
    rozmiar: 25,
    items: rows.map((r) => ({
      id: r.id,
      wykonawca: r.wykonawca?.nazwa_wyswietlana ?? "—",
      akcja: r.akcja,
      typ_obiektu: r.typ_obiektu,
      obiekt_id: r.obiekt_id,
      dane: r.dane,
      utworzono: r.utworzono.toISOString(),
    })),
  };
}
