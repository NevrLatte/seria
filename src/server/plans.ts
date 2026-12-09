import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { ApiError, conflict, forbidden, notFound } from "./errors";
import { num } from "./http";
import { audit } from "./audit";
import type { PlanInput } from "@/lib/validation";
import { dateOnlyUtc, dayKey } from "@/lib/time";

export const planInclude = {
  dni: {
    where: { zarchiwizowano: null },
    orderBy: { kolejnosc: "asc" },
    include: {
      cwiczenia: {
        orderBy: { kolejnosc: "asc" },
        include: {
          cwiczenie: { include: { sprzet: true } },
          tygodnie: { orderBy: { tydzien: "asc" } },
        },
      },
    },
  },
  plan_zrodlowy: { select: { id: true, nazwa: true } },
} satisfies Prisma.PlanInclude;

type PlanRow = Prisma.PlanGetPayload<{ include: typeof planInclude }>;

export function serializePlan(p: PlanRow) {
  return {
    id: p.id,
    nazwa: p.nazwa,
    opis: p.opis,
    cel: p.cel,
    poziom: p.poziom,
    liczba_tygodni: p.liczba_tygodni,
    krok_progresji_kg: num(p.krok_progresji_kg),
    szacowany_czas_min: p.szacowany_czas_min,
    status: p.status,
    szablon: p.szablon,
    wersja: p.wersja,
    wlasciciel_id: p.wlasciciel_id,
    plan_zrodlowy: p.plan_zrodlowy,
    zmieniono: p.zmieniono.toISOString(),
    utworzono: p.utworzono.toISOString(),
    dni_w_tygodniu: p.dni.length,
    dni: p.dni.map((d) => ({
      id: d.id,
      nazwa: d.nazwa,
      kolejnosc: d.kolejnosc,
      cwiczenia: d.cwiczenia.map((c) => ({
        id: c.id,
        cwiczenie_id: c.cwiczenie_id,
        cwiczenie: {
          id: c.cwiczenie.id,
          nazwa: c.cwiczenie.nazwa,
          slug: c.cwiczenie.slug,
          typ_pomiaru: c.cwiczenie.typ_pomiaru,
          tryb_obciazenia: c.cwiczenie.tryb_obciazenia,
          jednostronne: c.cwiczenie.jednostronne,
          sprzet: c.cwiczenie.sprzet.nazwa,
          status: c.cwiczenie.status,
        },
        kolejnosc: c.kolejnosc,
        docelowe_serie: c.docelowe_serie,
        docelowe_powtorzenia: c.docelowe_powtorzenia,
        docelowy_ciezar_kg: num(c.docelowy_ciezar_kg),
        procent_1rm: num(c.procent_1rm),
        docelowy_czas_s: c.docelowy_czas_s,
        przerwa_s: c.przerwa_s,
        tygodnie: c.tygodnie.map((t) => ({
          tydzien: t.tydzien,
          docelowe_serie: t.docelowe_serie,
          docelowe_powtorzenia: t.docelowe_powtorzenia,
          docelowy_ciezar_kg: num(t.docelowy_ciezar_kg),
          procent_1rm: num(t.procent_1rm),
          docelowy_czas_s: t.docelowy_czas_s,
          przerwa_s: t.przerwa_s,
        })),
      })),
    })),
  };
}
export type PlanDTO = ReturnType<typeof serializePlan>;

/** Szacowany czas sesji, gdy nie podano: suma serii × (czas serii + przerwa) dla najdłuższego dnia. */
export function estimateMinutes(p: PlanDTO): number | null {
  if (p.szacowany_czas_min) return p.szacowany_czas_min;
  if (p.dni.length === 0) return null;
  const perDay = p.dni.map((d) =>
    d.cwiczenia.reduce((acc, c) => acc + c.docelowe_serie * ((c.docelowy_czas_s ?? 40) + c.przerwa_s), 0),
  );
  return Math.max(5, Math.round(Math.max(...perDay) / 60 / 5) * 5);
}

// ───────── Katalog szablonów ─────────

export async function listTemplates(cel?: "sila" | "hipertrofia" | "ogolna") {
  const rows = await prisma.plan.findMany({
    where: { szablon: true, status: "opublikowany", ...(cel ? { cel } : {}) },
    include: planInclude,
    orderBy: { utworzono: "asc" },
  });
  return rows.map((r) => {
    const p = serializePlan(r);
    return { ...p, szacowany_czas_min: estimateMinutes(p) };
  });
}

export async function getPlanForRead(userId: string, isAdmin: boolean, id: string) {
  const p = await prisma.plan.findUnique({ where: { id }, include: planInclude });
  if (!p) throw notFound("Nie znaleziono planu");
  const canRead = p.wlasciciel_id === userId || (p.szablon && (p.status === "opublikowany" || isAdmin));
  if (!canRead) throw notFound("Nie znaleziono planu");
  const dto = serializePlan(p);
  return { ...dto, szacowany_czas_min: estimateMinutes(dto) };
}

async function loadOwnPlan(tx: Tx, userId: string, id: string, isAdminTemplate = false) {
  const p = await tx.plan.findUnique({ where: { id } });
  if (!p) throw notFound("Nie znaleziono planu");
  if (isAdminTemplate) {
    if (!p.szablon) throw notFound("Nie znaleziono planu");
  } else if (p.wlasciciel_id !== userId) {
    // szablon systemowy lub cudzy plan – zwykłe konto nie może go zmieniać
    throw p.szablon
      ? forbidden("Gotowego planu nie można edytować – dodaj go do swoich planów")
      : notFound("Nie znaleziono planu");
  }
  return p;
}

// ───────── Zapis planu (tworzenie / aktualizacja z różnicowaniem) ─────────

async function validateExercises(tx: Tx, input: PlanInput) {
  const ids = [...new Set(input.dni.flatMap((d) => d.cwiczenia.map((c) => c.cwiczenie_id)))];
  const found = await tx.cwiczenie.findMany({
    where: { id: { in: ids } },
    select: { id: true, status: true, typ_pomiaru: true, tryb_obciazenia: true },
  });
  const map = new Map(found.map((f) => [f.id, f]));
  const fields: Record<string, string> = {};
  input.dni.forEach((d, di) =>
    d.cwiczenia.forEach((c, ci) => {
      const ex = map.get(c.cwiczenie_id);
      const key = `dni.${di}.cwiczenia.${ci}`;
      if (!ex || ex.status !== "opublikowane") {
        // ukryte ćwiczenie może pozostać w istniejącym planie, ale nie można go dodać nowo
        if (!(ex && ex.status === "ukryte" && c.id))
          fields[`${key}.cwiczenie_id`] = "Ćwiczenie jest niedostępne";
        return;
      }
      if (ex.typ_pomiaru === "czas" && !c.docelowy_czas_s) fields[`${key}.docelowy_czas_s`] = "Podaj czas";
      if (ex.typ_pomiaru !== "czas" && !c.docelowe_powtorzenia)
        fields[`${key}.docelowe_powtorzenia`] = "Podaj powtórzenia";
      for (const w of c.tygodnie)
        if (w.tydzien > input.liczba_tygodni) fields[`${key}.tygodnie`] = "Tydzień poza zakresem planu";
    }),
  );
  if (Object.keys(fields).length)
    throw new ApiError(400, "niepoprawne_dane", "Popraw ćwiczenia w planie", fields);
  return map;
}

function normalizeTargets(
  c: PlanInput["dni"][number]["cwiczenia"][number],
  typ: string | undefined,
): Omit<Prisma.CwiczeniePlanuUncheckedCreateInput, "dzien_planu_id" | "kolejnosc" | "cwiczenie_id"> {
  const czas = typ === "czas";
  const ciezar = typ === "ciezar_powtorzenia";
  return {
    docelowe_serie: c.docelowe_serie,
    docelowe_powtorzenia: czas ? null : c.docelowe_powtorzenia,
    docelowy_czas_s: czas ? c.docelowy_czas_s : null,
    docelowy_ciezar_kg: ciezar || typ === "powtorzenia" ? c.docelowy_ciezar_kg : null,
    procent_1rm: ciezar ? c.procent_1rm : null,
    przerwa_s: c.przerwa_s,
  };
}

const OFFSET_TMP = 50_000;
const OFFSET_ARCH = 20_000;

/** Zapisuje dni/ćwiczenia/tygodnie planu w transakcji. Istniejące wiersze dopasowywane po id. */
async function writePlanStructure(tx: Tx, planId: string, input: PlanInput) {
  const exMap = await validateExercises(tx, input);
  const existingDays = await tx.dzienPlanu.findMany({
    where: { plan_id: planId },
    include: { cwiczenia: true, _count: { select: { treningi: true } } },
  });
  const active = existingDays.filter((d) => !d.zarchiwizowano);
  const archivedCount = existingDays.length - active.length;
  const dayIds = new Set(active.map((d) => d.id));
  const exIds = new Set(active.flatMap((d) => d.cwiczenia.map((c) => c.id)));

  // tymczasowe przesunięcie kolejności, aby uniknąć kolizji UNIQUE przy przestawianiu
  if (active.length) {
    await tx.$executeRaw`UPDATE dni_planu SET kolejnosc = kolejnosc + ${OFFSET_TMP} WHERE plan_id = ${planId}::uuid AND zarchiwizowano IS NULL`;
    await tx.$executeRaw`UPDATE cwiczenia_planu SET kolejnosc = kolejnosc + ${OFFSET_TMP} WHERE dzien_planu_id IN (SELECT id FROM dni_planu WHERE plan_id = ${planId}::uuid AND zarchiwizowano IS NULL)`;
  }

  const keptDays = new Set<string>();
  const keptEx = new Set<string>();
  for (const [di, d] of input.dni.entries()) {
    let dayId: string;
    if (d.id && dayIds.has(d.id)) {
      dayId = d.id;
      await tx.dzienPlanu.update({ where: { id: dayId }, data: { nazwa: d.nazwa, kolejnosc: di + 1 } });
    } else {
      dayId = (await tx.dzienPlanu.create({ data: { plan_id: planId, nazwa: d.nazwa, kolejnosc: di + 1 } }))
        .id;
    }
    keptDays.add(dayId);
    for (const [ci, c] of d.cwiczenia.entries()) {
      const targets = normalizeTargets(c, exMap.get(c.cwiczenie_id)?.typ_pomiaru);
      let cpId: string;
      if (c.id && exIds.has(c.id) && !keptEx.has(c.id)) {
        cpId = c.id;
        await tx.cwiczeniePlanu.update({
          where: { id: cpId },
          data: { ...targets, dzien_planu_id: dayId, cwiczenie_id: c.cwiczenie_id, kolejnosc: ci + 1 },
        });
        await tx.celCwiczeniaTygodnia.deleteMany({ where: { cwiczenie_planu_id: cpId } });
      } else {
        cpId = (
          await tx.cwiczeniePlanu.create({
            data: { ...targets, dzien_planu_id: dayId, cwiczenie_id: c.cwiczenie_id, kolejnosc: ci + 1 },
          })
        ).id;
      }
      keptEx.add(cpId);
      const weeks = new Map<number, (typeof c.tygodnie)[number]>();
      for (const w of c.tygodnie) weeks.set(w.tydzien, w);
      const rows = [...weeks.values()].filter(
        (w) =>
          w.docelowe_serie !== null ||
          w.docelowe_powtorzenia !== null ||
          w.docelowy_ciezar_kg !== null ||
          w.procent_1rm !== null ||
          w.docelowy_czas_s !== null ||
          w.przerwa_s !== null,
      );
      if (rows.length)
        await tx.celCwiczeniaTygodnia.createMany({
          data: rows.map((w) => ({ ...w, cwiczenie_planu_id: cpId })),
        });
    }
  }

  // usunięte ćwiczenia planu (historia zachowuje migawki – FK SET NULL)
  const removedEx = [...exIds].filter((id) => !keptEx.has(id));
  if (removedEx.length) await tx.cwiczeniePlanu.deleteMany({ where: { id: { in: removedEx } } });

  // usunięte dni: z historią → archiwizacja, bez historii → usunięcie
  let arch = archivedCount;
  for (const d of active) {
    if (keptDays.has(d.id)) continue;
    if (d._count.treningi > 0) {
      arch += 1;
      await tx.dzienPlanu.update({
        where: { id: d.id },
        data: { zarchiwizowano: new Date(), kolejnosc: OFFSET_ARCH + arch },
      });
    } else {
      await tx.dzienPlanu.delete({ where: { id: d.id } });
    }
  }
}

function planData(input: PlanInput) {
  return {
    nazwa: input.nazwa,
    opis: input.opis ?? null,
    cel: input.cel,
    poziom: input.poziom,
    liczba_tygodni: input.liczba_tygodni,
    krok_progresji_kg: input.krok_progresji_kg,
    szacowany_czas_min: input.szacowany_czas_min,
    status: input.status,
  };
}

export async function createPlan(
  actorId: string,
  input: PlanInput,
  opts: { zrodloId?: string | null; szablon?: boolean } = {},
) {
  return prisma.$transaction(async (tx) => {
    if (opts.zrodloId) {
      const src = await tx.plan.findUnique({ where: { id: opts.zrodloId } });
      const readable =
        src && (src.wlasciciel_id === actorId || (src.szablon && src.status === "opublikowany"));
      if (!readable) throw notFound("Nie znaleziono planu źródłowego");
    }
    const plan = await tx.plan.create({
      data: {
        ...planData(input),
        szablon: !!opts.szablon,
        wlasciciel_id: opts.szablon ? null : actorId,
        plan_zrodlowy_id: opts.zrodloId ?? null,
      },
    });
    await writePlanStructure(tx, plan.id, input);
    if (opts.szablon)
      await audit(tx, {
        wykonawca_id: actorId,
        akcja: "utworzenie_szablonu",
        typ_obiektu: "plan",
        obiekt_id: plan.id,
        dane: { nazwa: plan.nazwa, status: plan.status },
      });
    const full = await tx.plan.findUniqueOrThrow({ where: { id: plan.id }, include: planInclude });
    return serializePlan(full);
  });
}

export async function updatePlan(
  actorId: string,
  id: string,
  input: PlanInput,
  opts: { adminTemplate?: boolean } = {},
) {
  return prisma.$transaction(async (tx) => {
    const p = await loadOwnPlan(tx, actorId, id, opts.adminTemplate);
    if (p.status === "zarchiwizowany" && !opts.adminTemplate)
      throw conflict("zarchiwizowany", "Plan jest zarchiwizowany – przywróć go, aby edytować");
    if (input.wersja !== undefined && input.wersja !== p.wersja)
      throw conflict(
        "konflikt_wersji",
        "Plan został w międzyczasie zmieniony na innym urządzeniu. Odśwież, aby zobaczyć aktualną wersję.",
        { wersja: p.wersja },
      );
    // optymistyczna blokada: wersja zwiększana warunkowo
    const upd = await tx.plan.updateMany({
      where: { id, wersja: p.wersja },
      data: { ...planData(input), wersja: { increment: 1 } },
    });
    if (upd.count !== 1)
      throw conflict("konflikt_wersji", "Plan został w międzyczasie zmieniony. Odśwież widok.");
    await writePlanStructure(tx, id, input);
    if (opts.adminTemplate)
      await audit(tx, {
        wykonawca_id: actorId,
        akcja: "edycja_szablonu",
        typ_obiektu: "plan",
        obiekt_id: id,
        dane: { nazwa: input.nazwa, status: input.status },
      });
    const full = await tx.plan.findUniqueOrThrow({ where: { id }, include: planInclude });
    return serializePlan(full);
  });
}

export function planToInput(p: PlanDTO): PlanInput {
  return {
    nazwa: p.nazwa,
    opis: p.opis,
    cel: p.cel,
    poziom: p.poziom,
    liczba_tygodni: p.liczba_tygodni,
    krok_progresji_kg: p.krok_progresji_kg,
    szacowany_czas_min: p.szacowany_czas_min,
    status: "opublikowany",
    dni: p.dni.map((d) => ({
      nazwa: d.nazwa,
      cwiczenia: d.cwiczenia.map((c) => ({
        cwiczenie_id: c.cwiczenie_id,
        docelowe_serie: c.docelowe_serie,
        docelowe_powtorzenia: c.docelowe_powtorzenia,
        docelowy_ciezar_kg: c.docelowy_ciezar_kg,
        procent_1rm: c.procent_1rm,
        docelowy_czas_s: c.docelowy_czas_s,
        przerwa_s: c.przerwa_s,
        tygodnie: c.tygodnie,
      })),
    })),
  };
}

/** Atomowa kopia planu (szablonu lub własnego) – dni, cele i tygodniowe modyfikacje. */
export async function copyPlan(userId: string, sourceId: string, nazwa?: string) {
  const src = await prisma.plan.findUnique({ where: { id: sourceId }, include: planInclude });
  const readable = src && (src.wlasciciel_id === userId || (src.szablon && src.status === "opublikowany"));
  if (!src || !readable) throw notFound("Nie znaleziono planu");
  const input = planToInput(serializePlan(src));
  input.nazwa = (nazwa ?? (src.szablon ? src.nazwa : `${src.nazwa} (kopia)`)).slice(0, 80);
  // ukryte ćwiczenia z szablonu nie są kopiowane (nie można ich dodać do nowego planu)
  return createPlan(userId, input, { zrodloId: src.id });
}

// ───────── Moje plany ─────────

export async function listMyPlans(userId: string, includeArchived = true) {
  const rows = await prisma.plan.findMany({
    where: { wlasciciel_id: userId, ...(includeArchived ? {} : { status: { not: "zarchiwizowany" } }) },
    include: {
      plan_zrodlowy: { select: { id: true, nazwa: true } },
      dni: { where: { zarchiwizowano: null }, select: { id: true } },
      realizacje: { orderBy: { utworzono: "desc" } },
    },
    orderBy: [{ zmieniono: "desc" }],
  });
  return rows
    .map((p) => {
      const activeR = p.realizacje.find((r) => r.aktywna);
      const finished = p.realizacje.find((r) => r.powod_zakonczenia === "ukonczona");
      const stan =
        p.status === "zarchiwizowany"
          ? "zarchiwizowany"
          : activeR
            ? "aktywny"
            : p.status === "szkic"
              ? "szkic"
              : finished
                ? "ukonczony"
                : "wlasny";
      return {
        id: p.id,
        nazwa: p.nazwa,
        cel: p.cel,
        poziom: p.poziom,
        status: p.status,
        stan,
        dni_w_tygodniu: p.dni.length,
        liczba_tygodni: p.liczba_tygodni,
        biezacy_tydzien: activeR?.biezacy_tydzien ?? null,
        realizacja_id: activeR?.id ?? null,
        ukonczono: finished?.data_zakonczenia?.toISOString() ?? null,
        plan_zrodlowy: p.plan_zrodlowy,
        zmieniono: p.zmieniono.toISOString(),
        wersja: p.wersja,
      };
    })
    .sort((a, b) => (a.stan === "aktywny" ? -1 : b.stan === "aktywny" ? 1 : 0));
}

export async function setPlanArchived(
  userId: string,
  id: string,
  archived: boolean,
  opts: { adminTemplate?: boolean } = {},
) {
  return prisma.$transaction(async (tx) => {
    const p = await loadOwnPlan(tx, userId, id, opts.adminTemplate);
    if (archived) {
      const active = await tx.realizacjaPlanu.findFirst({ where: { plan_id: id, aktywna: true } });
      if (active) throw conflict("aktywna_realizacja", "Najpierw zakończ realizację tego planu");
    }
    await tx.plan.update({
      where: { id },
      data: {
        status: archived ? "zarchiwizowany" : opts.adminTemplate ? "szkic" : "opublikowany",
        wersja: { increment: 1 },
      },
    });
    if (opts.adminTemplate)
      await audit(tx, {
        wykonawca_id: userId,
        akcja: archived ? "archiwizacja_szablonu" : "przywrocenie_szablonu",
        typ_obiektu: "plan",
        obiekt_id: id,
        dane: { nazwa: p.nazwa },
      });
    return { ok: true };
  });
}

/** Usunięcie planu bez historii; plan z realizacjami jest archiwizowany. */
export async function deletePlan(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    await loadOwnPlan(tx, userId, id);
    const used = await tx.realizacjaPlanu.count({ where: { plan_id: id } });
    if (used > 0) {
      const active = await tx.realizacjaPlanu.findFirst({ where: { plan_id: id, aktywna: true } });
      if (active) throw conflict("aktywna_realizacja", "Najpierw zakończ realizację tego planu");
      await tx.plan.update({ where: { id }, data: { status: "zarchiwizowany" } });
      return { ok: true, zarchiwizowano: true };
    }
    await tx.plan.updateMany({ where: { plan_zrodlowy_id: id }, data: { plan_zrodlowy_id: null } });
    await tx.plan.delete({ where: { id } });
    return { ok: true, zarchiwizowano: false };
  });
}

// ───────── Realizacja ─────────

export async function activatePlan(userId: string, planId: string, opts: { zastap: boolean; tz: string }) {
  try {
    return await prisma.$transaction(async (tx) => {
      const p = await loadOwnPlan(tx, userId, planId);
      if (p.status !== "opublikowany")
        throw conflict("zly_status", "Aktywować można tylko gotowy (nie szkic, nie zarchiwizowany) plan");
      const days = await tx.dzienPlanu.findMany({
        where: { plan_id: planId, zarchiwizowano: null },
        include: { _count: { select: { cwiczenia: true } } },
      });
      if (days.length === 0)
        throw new ApiError(400, "niekompletny", "Plan musi mieć co najmniej jeden dzień");
      const empty = days.find((d) => d._count.cwiczenia === 0);
      if (empty) throw new ApiError(400, "niekompletny", `Dzień „${empty.nazwa}” nie ma ćwiczeń`);
      const current = await tx.realizacjaPlanu.findFirst({
        where: { uzytkownik_id: userId, aktywna: true },
        include: { plan: true },
      });
      if (current) {
        if (current.plan_id === planId) throw conflict("juz_aktywny", "Ten plan jest już aktywny");
        if (!opts.zastap)
          throw conflict(
            "aktywna_realizacja",
            `Masz aktywny plan „${current.plan.nazwa}”. Potwierdź zakończenie jego realizacji.`,
            {
              plan: current.plan.nazwa,
            },
          );
        const running = await tx.trening.findFirst({
          where: { uzytkownik_id: userId, status: "w_toku", realizacja_id: current.id },
        });
        if (running) throw conflict("trening_w_toku", "Zakończ trwający trening przed zmianą planu");
        await tx.realizacjaPlanu.update({
          where: { id: current.id },
          data: {
            aktywna: false,
            data_zakonczenia: dateOnlyUtc(dayKey(new Date(), opts.tz)),
            powod_zakonczenia: "zastapiona",
          },
        });
      }
      const r = await tx.realizacjaPlanu.create({
        data: {
          uzytkownik_id: userId,
          plan_id: planId,
          data_startu: dateOnlyUtc(dayKey(new Date(), opts.tz)),
          biezacy_tydzien: 1,
          aktywna: true,
        },
      });
      return { realizacja_id: r.id };
    });
  } catch (e) {
    // równoległe aktywacje – częściowy indeks UNIQUE odrzuca drugą
    if (e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002")
      throw conflict("aktywna_realizacja", "Inny plan został właśnie aktywowany. Odśwież widok.");
    throw e;
  }
}

export async function endRealization(userId: string, realizacjaId: string, tz: string) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.realizacjaPlanu.findUnique({ where: { id: realizacjaId } });
    if (!r || r.uzytkownik_id !== userId) throw notFound("Nie znaleziono realizacji");
    if (!r.aktywna) throw conflict("zly_status", "Realizacja jest już zakończona");
    const running = await tx.trening.findFirst({
      where: { uzytkownik_id: userId, status: "w_toku", realizacja_id: r.id },
    });
    if (running) throw conflict("trening_w_toku", "Zakończ trwający trening przed zakończeniem planu");
    await tx.realizacjaPlanu.update({
      where: { id: r.id },
      data: {
        aktywna: false,
        data_zakonczenia: dateOnlyUtc(dayKey(new Date(), tz)),
        powod_zakonczenia: "zakonczona_wczesniej",
      },
    });
    return { ok: true };
  });
}

export async function addExerciseToPlan(
  userId: string,
  d: {
    plan_id: string;
    dzien_id: string;
    cwiczenie_id: string;
    docelowe_serie: number;
    docelowe_powtorzenia: number | null;
    docelowy_ciezar_kg: number | null;
    docelowy_czas_s: number | null;
    przerwa_s: number;
  },
) {
  return prisma.$transaction(async (tx) => {
    const p = await loadOwnPlan(tx, userId, d.plan_id);
    if (p.status === "zarchiwizowany") throw conflict("zarchiwizowany", "Plan jest zarchiwizowany");
    const day = await tx.dzienPlanu.findUnique({ where: { id: d.dzien_id } });
    if (!day || day.plan_id !== p.id || day.zarchiwizowano) throw notFound("Nie znaleziono dnia planu");
    const ex = await tx.cwiczenie.findUnique({ where: { id: d.cwiczenie_id } });
    if (!ex || ex.status !== "opublikowane") throw notFound("Nie znaleziono ćwiczenia");
    if (ex.typ_pomiaru === "czas" && !d.docelowy_czas_s)
      throw new ApiError(400, "niepoprawne_dane", "Podaj czas", { docelowy_czas_s: "Podaj czas" });
    if (ex.typ_pomiaru !== "czas" && !d.docelowe_powtorzenia)
      throw new ApiError(400, "niepoprawne_dane", "Podaj powtórzenia", {
        docelowe_powtorzenia: "Podaj powtórzenia",
      });
    const max = await tx.cwiczeniePlanu.aggregate({
      where: { dzien_planu_id: day.id },
      _max: { kolejnosc: true },
    });
    await tx.cwiczeniePlanu.create({
      data: {
        dzien_planu_id: day.id,
        cwiczenie_id: ex.id,
        kolejnosc: (max._max.kolejnosc ?? 0) + 1,
        docelowe_serie: d.docelowe_serie,
        docelowe_powtorzenia: ex.typ_pomiaru === "czas" ? null : d.docelowe_powtorzenia,
        docelowy_czas_s: ex.typ_pomiaru === "czas" ? d.docelowy_czas_s : null,
        docelowy_ciezar_kg: ex.typ_pomiaru === "czas" ? null : d.docelowy_ciezar_kg,
        przerwa_s: d.przerwa_s,
      },
    });
    await tx.plan.update({ where: { id: p.id }, data: { wersja: { increment: 1 } } });
    return { ok: true };
  });
}
