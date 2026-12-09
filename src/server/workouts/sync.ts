/** Protokół synchronizacji v1: deduplikacja po client_mutation_id i zastosowanie mutacji w transakcji. */
import { Prisma } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { ApiError, conflict, forbidden, notFound } from "../errors";
import { num } from "../http";
import { mutationSchema, type Mutation } from "@/lib/validation";
import { type TypPomiaru } from "@/lib/metrics";
import { serializeSet } from "./dto";
import {
  clampTime,
  ownedExercise,
  ownedSet,
  ownedWorkout,
  renumberExercises,
  renumberSets,
  touchWorkout,
  validateDoneSet,
  type Ctx,
  type SetIn,
} from "./helpers";
import { finishWorkout } from "./finish";

// ───────── Synchronizacja ─────────

export type MutationResult =
  | { client_mutation_id: string; status: "zastosowano" | "duplikat"; wynik: unknown }
  | {
      client_mutation_id: string;
      status: "konflikt" | "odrzucono";
      blad: { code: string; message: string; details?: unknown };
    };

export async function processMutations(ctx: Ctx, raw: unknown[]): Promise<MutationResult[]> {
  const out: MutationResult[] = [];
  for (const item of raw) {
    const cmid =
      item && typeof item === "object" && "client_mutation_id" in item
        ? String((item as { client_mutation_id: unknown }).client_mutation_id)
        : "";
    const parsed = mutationSchema.safeParse(item);
    if (!parsed.success) {
      out.push({
        client_mutation_id: cmid,
        status: "odrzucono",
        blad: { code: "niepoprawne_dane", message: parsed.error.issues[0]?.message ?? "Niepoprawna mutacja" },
      });
      continue;
    }
    out.push(await processOne(ctx, parsed.data));
  }
  return out;
}

async function processOne(ctx: Ctx, m: Mutation): Promise<MutationResult> {
  const prior = await prisma.mutacjaKlienta.findUnique({
    where: {
      uzytkownik_id_client_mutation_id: {
        uzytkownik_id: ctx.userId,
        client_mutation_id: m.client_mutation_id,
      },
    },
  });
  if (prior) return { client_mutation_id: m.client_mutation_id, status: "duplikat", wynik: prior.wynik };
  try {
    const wynik = await prisma.$transaction(
      async (tx) => {
        const res = await apply(tx, ctx, m);
        await tx.mutacjaKlienta.create({
          data: {
            uzytkownik_id: ctx.userId,
            client_mutation_id: m.client_mutation_id,
            typ: m.typ,
            wynik: (res ?? {}) as Prisma.InputJsonValue,
          },
        });
        return res;
      },
      { timeout: 20_000 },
    );
    return { client_mutation_id: m.client_mutation_id, status: "zastosowano", wynik };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await prisma.mutacjaKlienta.findUnique({
        where: {
          uzytkownik_id_client_mutation_id: {
            uzytkownik_id: ctx.userId,
            client_mutation_id: m.client_mutation_id,
          },
        },
      });
      if (again) return { client_mutation_id: m.client_mutation_id, status: "duplikat", wynik: again.wynik };
      // drugi trening w toku (wyścig równoległych żądań)
      if (m.typ === "trening.start") {
        const other = await prisma.trening.findFirst({
          where: { uzytkownik_id: ctx.userId, status: "w_toku" },
        });
        return {
          client_mutation_id: m.client_mutation_id,
          status: "konflikt",
          blad: {
            code: "aktywny_trening_istnieje",
            message: "Na koncie trwa już inny trening.",
            details: other
              ? { id: other.id, tytul: other.tytul, rozpoczeto: other.rozpoczeto.toISOString() }
              : undefined,
          },
        };
      }
    }
    if (e instanceof ApiError) {
      return {
        client_mutation_id: m.client_mutation_id,
        status: e.status === 409 ? "konflikt" : "odrzucono",
        blad: { code: e.code, message: e.message, details: e.details },
      };
    }
    console.error("[sync] błąd mutacji", m.typ, e instanceof Error ? e.message.slice(0, 300) : e);
    throw e;
  }
}

async function apply(tx: Tx, ctx: Ctx, m: Mutation): Promise<unknown> {
  const { userId, device } = ctx;
  switch (m.typ) {
    case "trening.start":
      return startWorkout(tx, ctx, m.dane);

    case "trening.aktualizuj": {
      const t = await ownedWorkout(tx, userId, m.dane.id, false);
      await tx.trening.update({
        where: { id: t.id },
        data: {
          ...(m.dane.tytul !== undefined ? { tytul: m.dane.tytul } : {}),
          ...(m.dane.notatki !== undefined ? { notatki: m.dane.notatki } : {}),
          wersja: { increment: 1 },
          urzadzenie: device,
        },
      });
      return { id: t.id };
    }

    case "trening.zakoncz":
      return finishWorkout(tx, ctx, m.dane.id, m.dane.zakonczono);

    case "trening.przerwij": {
      const t = await ownedWorkout(tx, userId, m.dane.id);
      await tx.seria.deleteMany({ where: { wykonano: null, cwiczenie_treningu: { trening_id: t.id } } });
      await tx.trening.update({
        where: { id: t.id },
        data: {
          status: "przerwany",
          zakonczono: clampTime(m.dane.zakonczono, t.rozpoczeto),
          wersja: { increment: 1 },
          urzadzenie: device,
        },
      });
      return { id: t.id, status: "przerwany" };
    }

    case "trening.anuluj": {
      const t = await ownedWorkout(tx, userId, m.dane.id);
      const done = await tx.seria.count({
        where: { wykonano: { not: null }, cwiczenie_treningu: { trening_id: t.id } },
      });
      if (done > 0)
        throw conflict("ma_serie", "Trening ma wykonane serie – użyj „Przerwij”, aby je zachować.");
      await tx.trening.delete({ where: { id: t.id } });
      return { id: t.id, usunieto: true };
    }

    case "cwiczenie.dodaj": {
      const d = m.dane;
      const t = await ownedWorkout(tx, userId, d.trening_id);
      const existing = await tx.cwiczenieTreningu.findUnique({ where: { id: d.id } });
      if (existing) {
        if (existing.trening_id !== t.id) throw forbidden();
        return { id: existing.id, kolejnosc: existing.kolejnosc };
      }
      const e = await tx.cwiczenie.findUnique({ where: { id: d.cwiczenie_id } });
      if (!e || !(e.status === "opublikowane" || e.status === "ukryte" || e.autor_id === userId))
        throw new ApiError(400, "niepoprawne_dane", "Ćwiczenie jest niedostępne");
      const max = await tx.cwiczenieTreningu.aggregate({
        where: { trening_id: t.id },
        _max: { kolejnosc: true },
      });
      const kolejnosc = Math.max(d.kolejnosc, (max._max.kolejnosc ?? 0) + 1);
      await insertWorkoutExercise(
        tx,
        t.id,
        { ...d, cwiczenie_planu_id: null },
        kolejnosc,
        e,
        new Set(),
        device,
      );
      await touchWorkout(tx, t.id, device);
      return { id: d.id, kolejnosc };
    }

    case "cwiczenie.usun": {
      const c = await tx.cwiczenieTreningu.findUnique({
        where: { id: m.dane.id },
        include: { trening: true },
      });
      if (!c) return { id: m.dane.id, usunieto: true }; // już usunięte
      if (c.trening.uzytkownik_id !== userId) throw notFound("Nie znaleziono ćwiczenia treningu");
      if (c.trening.status !== "w_toku")
        throw conflict("trening_zakonczony", "Ten trening został już zakończony.");
      await tx.cwiczenieTreningu.delete({ where: { id: c.id } });
      await renumberExercises(tx, c.trening_id);
      await touchWorkout(tx, c.trening_id, device);
      return { id: c.id, usunieto: true };
    }

    case "cwiczenie.kolejnosc": {
      const t = await ownedWorkout(tx, userId, m.dane.trening_id);
      await renumberExercises(tx, t.id, m.dane.kolejnosc);
      await touchWorkout(tx, t.id, device);
      return { id: t.id };
    }

    case "cwiczenie.notatka": {
      const c = await ownedExercise(tx, userId, m.dane.id);
      await tx.cwiczenieTreningu.update({
        where: { id: c.id },
        data: { notatka: m.dane.notatka, wersja: { increment: 1 }, urzadzenie: device },
      });
      return { id: c.id };
    }

    case "seria.dodaj": {
      const d = m.dane;
      const c = await ownedExercise(tx, userId, d.cwiczenie_treningu_id);
      const existing = await tx.seria.findUnique({ where: { id: d.id } });
      if (existing) {
        if (existing.cwiczenie_treningu_id !== c.id) throw forbidden();
        return { id: existing.id, numer: existing.numer, wersja: existing.wersja };
      }
      validateDoneSet(d, c.typ_pomiaru);
      const max = await tx.seria.aggregate({ where: { cwiczenie_treningu_id: c.id }, _max: { numer: true } });
      const taken = await tx.seria.findFirst({ where: { cwiczenie_treningu_id: c.id, numer: d.numer } });
      const numer = taken ? (max._max.numer ?? 0) + 1 : d.numer;
      await tx.seria.create({
        data: {
          id: d.id,
          cwiczenie_treningu_id: c.id,
          numer,
          typ: d.typ,
          ciezar_kg: d.ciezar_kg,
          powtorzenia: d.powtorzenia,
          czas_s: d.czas_s,
          rpe: d.rpe ?? null,
          wykonano: d.wykonano ? clampTime(d.wykonano) : null,
          urzadzenie: device,
        },
      });
      if (taken) await renumberSets(tx, c.id);
      await touchWorkout(tx, c.trening_id, device);
      const created = await tx.seria.findUniqueOrThrow({ where: { id: d.id } });
      return { id: d.id, numer: created.numer, wersja: 1 };
    }

    case "seria.zmien": {
      const d = m.dane;
      const s = await ownedSet(tx, userId, d.id);
      const changes: Prisma.SeriaUpdateInput = {};
      if (d.typ !== undefined) changes.typ = d.typ;
      if (d.ciezar_kg !== undefined) changes.ciezar_kg = d.ciezar_kg;
      if (d.powtorzenia !== undefined) changes.powtorzenia = d.powtorzenia;
      if (d.czas_s !== undefined) changes.czas_s = d.czas_s;
      if (d.rpe !== undefined) changes.rpe = d.rpe;
      if (d.wykonano !== undefined) changes.wykonano = d.wykonano ? clampTime(d.wykonano) : null;
      const current = serializeSet(s);
      // wykrywanie konfliktu: zmiana z innego urządzenia od wersji bazowej
      if (
        m.baza_wersja !== null &&
        m.baza_wersja !== undefined &&
        m.baza_wersja !== s.wersja &&
        s.urzadzenie &&
        s.urzadzenie !== device
      ) {
        const differs =
          (d.ciezar_kg !== undefined && d.ciezar_kg !== current.ciezar_kg) ||
          (d.powtorzenia !== undefined && d.powtorzenia !== current.powtorzenia) ||
          (d.czas_s !== undefined && d.czas_s !== current.czas_s) ||
          (d.rpe !== undefined && d.rpe !== current.rpe) ||
          (d.typ !== undefined && d.typ !== current.typ) ||
          (d.wykonano !== undefined && !!d.wykonano !== !!current.wykonano);
        if (differs)
          throw conflict("konflikt_serii", "Ta seria została zmieniona na innym urządzeniu.", {
            serwer: current,
          });
      }
      const merged: SetIn = {
        typ: (d.typ ?? s.typ) as SetIn["typ"],
        ciezar_kg: d.ciezar_kg !== undefined ? d.ciezar_kg : num(s.ciezar_kg),
        powtorzenia: d.powtorzenia !== undefined ? d.powtorzenia : s.powtorzenia,
        czas_s: d.czas_s !== undefined ? d.czas_s : s.czas_s,
        wykonano: d.wykonano !== undefined ? d.wykonano : (s.wykonano?.toISOString() ?? null),
      };
      validateDoneSet(merged, s.cwiczenie_treningu.typ_pomiaru);
      const upd = await tx.seria.update({
        where: { id: s.id },
        data: { ...changes, wersja: { increment: 1 }, urzadzenie: device },
      });
      await touchWorkout(tx, s.cwiczenie_treningu.trening_id, device);
      return { id: s.id, wersja: upd.wersja };
    }

    case "seria.usun": {
      const s = await tx.seria.findUnique({
        where: { id: m.dane.id },
        include: { cwiczenie_treningu: { include: { trening: true } } },
      });
      if (!s) return { id: m.dane.id, usunieto: true };
      if (s.cwiczenie_treningu.trening.uzytkownik_id !== userId) throw notFound("Nie znaleziono serii");
      if (s.cwiczenie_treningu.trening.status !== "w_toku")
        throw conflict("trening_zakonczony", "Ten trening został już zakończony.");
      await tx.seria.delete({ where: { id: s.id } });
      await renumberSets(tx, s.cwiczenie_treningu_id);
      await touchWorkout(tx, s.cwiczenie_treningu.trening_id, device);
      return { id: s.id, usunieto: true };
    }
  }
}

type StartData = Extract<Mutation, { typ: "trening.start" }>["dane"];

/** Atomowe utworzenie treningu z ćwiczeniami, seriami i migawkami celów (lub zwrot istniejącego – idempotencja). */
async function startWorkout(tx: Tx, ctx: Ctx, d: StartData) {
  const { userId, device } = ctx;
  const existing = await tx.trening.findUnique({ where: { id: d.id } });
  if (existing) {
    if (existing.uzytkownik_id !== userId) throw forbidden();
    return { id: existing.id, wersja: existing.wersja };
  }
  const other = await tx.trening.findFirst({ where: { uzytkownik_id: userId, status: "w_toku" } });
  if (other)
    throw conflict("aktywny_trening_istnieje", "Na koncie trwa już inny trening.", {
      id: other.id,
      tytul: other.tytul,
      rozpoczeto: other.rozpoczeto.toISOString(),
    });
  let realizacja: { id: string; plan_id: string; biezacy_tydzien: number; nazwa: string } | null = null;
  if (d.realizacja_id) {
    const r = await tx.realizacjaPlanu.findUnique({
      where: { id: d.realizacja_id },
      include: { plan: true },
    });
    if (!r || r.uzytkownik_id !== userId) throw notFound("Nie znaleziono realizacji planu");
    realizacja = {
      id: r.id,
      plan_id: r.plan_id,
      biezacy_tydzien: r.biezacy_tydzien,
      nazwa: r.plan.nazwa,
    };
  }
  let dzienId: string | null = null;
  if (d.dzien_planu_id && realizacja) {
    const day = await tx.dzienPlanu.findUnique({ where: { id: d.dzien_planu_id } });
    if (day && day.plan_id === realizacja.plan_id) dzienId = day.id;
  }
  const exIds = [...new Set(d.cwiczenia.map((c) => c.cwiczenie_id))];
  const exRows = await tx.cwiczenie.findMany({ where: { id: { in: exIds } } });
  const exMap = new Map(exRows.map((e) => [e.id, e]));
  for (const c of d.cwiczenia) {
    const e = exMap.get(c.cwiczenie_id);
    if (!e || !(e.status === "opublikowane" || e.status === "ukryte" || e.autor_id === userId))
      throw new ApiError(400, "niepoprawne_dane", "Ćwiczenie jest niedostępne");
  }
  const cpIds = d.cwiczenia.map((c) => c.cwiczenie_planu_id).filter((x): x is string => !!x);
  const cpRows = dzienId
    ? await tx.cwiczeniePlanu.findMany({ where: { id: { in: cpIds }, dzien_planu_id: dzienId } })
    : [];
  const cpOk = new Set(cpRows.map((c) => c.id));
  const rozpoczeto = clampTime(d.rozpoczeto);
  await tx.trening.create({
    data: {
      id: d.id,
      uzytkownik_id: userId,
      realizacja_id: realizacja?.id ?? null,
      dzien_planu_id: dzienId,
      tytul: d.tytul,
      nazwa_planu: realizacja?.nazwa ?? null,
      tydzien_realizacji: realizacja ? realizacja.biezacy_tydzien : null,
      rozpoczeto,
      status: "w_toku",
      notatki: d.notatki ?? null,
      urzadzenie: device,
    },
  });
  const sorted = [...d.cwiczenia].sort((a, b) => a.kolejnosc - b.kolejnosc);
  for (const [i, c] of sorted.entries())
    await insertWorkoutExercise(tx, d.id, c, i + 1, exMap.get(c.cwiczenie_id)!, cpOk, device);
  return { id: d.id, wersja: 1 };
}

async function insertWorkoutExercise(
  tx: Tx,
  treningId: string,
  c:
    | Extract<Mutation, { typ: "cwiczenie.dodaj" }>["dane"]
    | Extract<Mutation, { typ: "trening.start" }>["dane"]["cwiczenia"][number],
  kolejnosc: number,
  e: {
    id: string;
    nazwa: string;
    typ_pomiaru: TypPomiaru;
    tryb_obciazenia: "calkowity" | "para" | "masa_ciala";
  },
  cpOk: Set<string>,
  device: string,
) {
  const exists = await tx.cwiczenieTreningu.findUnique({ where: { id: c.id } });
  if (exists) throw conflict("duplikat_id", "Identyfikator ćwiczenia jest już zajęty");
  const snap = c.migawka;
  await tx.cwiczenieTreningu.create({
    data: {
      id: c.id,
      trening_id: treningId,
      cwiczenie_id: e.id,
      cwiczenie_planu_id:
        c.cwiczenie_planu_id && cpOk.has(c.cwiczenie_planu_id) ? c.cwiczenie_planu_id : null,
      kolejnosc,
      notatka: c.notatka ?? null,
      // nazwa/typ/tryb zawsze z bazy (nie ufamy klientowi), cele – z planu przekazanego przez klienta (własne dane)
      nazwa_cwiczenia: e.nazwa,
      typ_pomiaru: e.typ_pomiaru,
      tryb_obciazenia: e.tryb_obciazenia,
      cel_serie: snap.cel_serie,
      cel_powtorzenia: e.typ_pomiaru === "czas" ? null : snap.cel_powtorzenia,
      cel_czas_s: e.typ_pomiaru === "czas" ? snap.cel_czas_s : null,
      cel_ciezar_kg: snap.cel_ciezar_kg,
      cel_procent_1rm: snap.cel_procent_1rm,
      cel_przerwa_s: snap.cel_przerwa_s,
      podstawa_ciezaru: snap.podstawa_ciezaru,
      urzadzenie: device,
    },
  });
  const sets = [...c.serie].sort((a, b) => a.numer - b.numer);
  for (const [i, s] of sets.entries()) {
    validateDoneSet(s, e.typ_pomiaru);
    const dup = await tx.seria.findUnique({ where: { id: s.id } });
    if (dup) throw conflict("duplikat_id", "Identyfikator serii jest już zajęty");
    await tx.seria.create({
      data: {
        id: s.id,
        cwiczenie_treningu_id: c.id,
        numer: i + 1,
        typ: s.typ,
        ciezar_kg: s.ciezar_kg,
        powtorzenia: s.powtorzenia,
        czas_s: e.typ_pomiaru === "czas" ? s.czas_s : null,
        rpe: s.rpe ?? null,
        wykonano: s.wykonano ? clampTime(s.wykonano) : null,
        urzadzenie: device,
      },
    });
  }
}
