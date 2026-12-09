/** Zakończenie treningu: zaliczenie dnia, przejście tygodnia, progresja liniowa (raz), rekordy, podsumowanie. */
import { prisma, type Tx } from "../db";
import { ApiError, conflict, notFound } from "../errors";
import { num } from "../http";
import { recomputeRecords } from "../records";
import { loadStep, meetsProgressionGoal, roundToStep } from "@/lib/metrics";
import { dateOnlyUtc, dayKey } from "@/lib/time";
import { serializeWorkout, workoutInclude, workoutStats } from "./dto";
import { clampTime, renumberExercises, renumberSets, type Ctx } from "./helpers";

export interface FinishSummary {
  trening_id: string;
  czas_ms: number;
  cwiczenia: number;
  serie: number;
  serie_robocze: number;
  objetosc: number;
  nowe_rekordy: {
    cwiczenie: string;
    typ: string;
    wartosc: number;
    ciezar_kg: number | null;
    powtorzenia: number | null;
    czas_s: number | null;
    seria_id: string;
  }[];
  progresja: { cwiczenie_planu_id: string; cwiczenie: string; z: number; na: number }[];
  zaliczono_dzien: boolean;
  nowy_tydzien: number | null;
  plan_ukonczony: boolean;
}

export async function finishWorkout(
  tx: Tx,
  ctx: Ctx,
  id: string,
  zakonczonoIso: string,
): Promise<FinishSummary> {
  const t = await tx.trening.findUnique({ where: { id } });
  if (!t || t.uzytkownik_id !== ctx.userId) throw notFound("Nie znaleziono treningu");
  if (t.status === "ukonczony") return buildSummary(tx, id, null, false, null, false);
  if (t.status !== "w_toku")
    throw conflict("trening_zakonczony", "Trening został przerwany i nie może zostać ukończony.");

  // „zapisz tylko wykonane”: nieodhaczone serie są usuwane, numeracja wyrównana
  await tx.seria.deleteMany({ where: { wykonano: null, cwiczenie_treningu: { trening_id: id } } });
  const doneValid = await tx.seria.count({
    where: { wykonano: { not: null }, cwiczenie_treningu: { trening_id: id } },
  });
  if (doneValid === 0)
    throw new ApiError(400, "brak_serii", "Aby ukończyć trening, zaznacz co najmniej jedną wykonaną serię.");
  const exercises = await tx.cwiczenieTreningu.findMany({
    where: { trening_id: id },
    include: { serie: true },
  });
  for (const ex of exercises) {
    if (ex.serie.length === 0 && !ex.notatka) await tx.cwiczenieTreningu.delete({ where: { id: ex.id } });
    else await renumberSets(tx, ex.id);
  }
  await renumberExercises(tx, id);

  const zakonczono = clampTime(zakonczonoIso, t.rozpoczeto);
  await tx.trening.update({
    where: { id },
    data: { status: "ukonczony", zakonczono, wersja: { increment: 1 }, urzadzenie: ctx.device },
  });

  // realizacja planu: zaliczenie dnia, przejście tygodnia, zakończenie planu
  let zaliczono = false;
  let nowyTydzien: number | null = null;
  let ukonczony = false;
  if (t.realizacja_id && t.dzien_planu_id) {
    const r = await tx.realizacjaPlanu.findUnique({
      where: { id: t.realizacja_id },
      include: { plan: true },
    });
    if (r && r.aktywna && t.tydzien_realizacji === r.biezacy_tydzien) {
      const already = await tx.trening.count({
        where: {
          realizacja_id: r.id,
          dzien_planu_id: t.dzien_planu_id,
          tydzien_realizacji: r.biezacy_tydzien,
          zalicza_dzien: true,
        },
      });
      if (already === 0) {
        zaliczono = true;
        await tx.trening.update({ where: { id }, data: { zalicza_dzien: true } });
        const days = await tx.dzienPlanu.findMany({
          where: { plan_id: r.plan_id, zarchiwizowano: null },
          select: { id: true },
        });
        const doneDays = await tx.trening.findMany({
          where: { realizacja_id: r.id, tydzien_realizacji: r.biezacy_tydzien, zalicza_dzien: true },
          select: { dzien_planu_id: true },
        });
        const doneSet = new Set(doneDays.map((d) => d.dzien_planu_id));
        if (days.every((d) => doneSet.has(d.id))) {
          if (r.biezacy_tydzien >= r.plan.liczba_tygodni) {
            ukonczony = true;
            await tx.realizacjaPlanu.update({
              where: { id: r.id },
              data: {
                aktywna: false,
                data_zakonczenia: dateOnlyUtc(dayKey(zakonczono, ctx.tz)),
                powod_zakonczenia: "ukonczona",
              },
            });
          } else {
            nowyTydzien = r.biezacy_tydzien + 1;
            await tx.realizacjaPlanu.update({ where: { id: r.id }, data: { biezacy_tydzien: nowyTydzien } });
          }
        }
      }
    }
  }

  // progresja liniowa – maksymalnie raz na trening
  const progresja: FinishSummary["progresja"] = [];
  if (t.realizacja_id && !t.progresja_zastosowana) {
    const r = await tx.realizacjaPlanu.findUnique({
      where: { id: t.realizacja_id },
      include: { plan: true },
    });
    const step = r ? num(r.plan.krok_progresji_kg) : null;
    if (r && step && step > 0) {
      const exs = await tx.cwiczenieTreningu.findMany({
        where: { trening_id: id },
        include: { serie: true },
      });
      for (const ex of exs) {
        if (!ex.cwiczenie_planu_id || ex.typ_pomiaru !== "ciezar_powtorzenia" || ex.cel_procent_1rm !== null)
          continue;
        const target = {
          cel_serie: ex.cel_serie,
          cel_powtorzenia: ex.cel_powtorzenia,
          cel_ciezar_kg: num(ex.cel_ciezar_kg),
        };
        const ok = meetsProgressionGoal(
          ex.serie.map((s) => ({
            typ: s.typ,
            ciezar_kg: num(s.ciezar_kg),
            powtorzenia: s.powtorzenia,
            czas_s: s.czas_s,
            wykonano: s.wykonano,
            numer: s.numer,
          })),
          target,
        );
        if (!ok || target.cel_ciezar_kg === null) continue;
        // para hantli: krok zaokrąglany do 2 kg łącznie (2 × 1 kg), żeby cel był osiągalny dostępnymi hantlami
        const unit = ex.tryb_obciazenia === "para" ? loadStep("para") : 0;
        let na = unit
          ? roundToStep(target.cel_ciezar_kg + step, unit)
          : Math.round((target.cel_ciezar_kg + step) * 100) / 100;
        if (na <= target.cel_ciezar_kg) na = target.cel_ciezar_kg + (unit || step);
        const prev = await tx.celRealizacji.findUnique({
          where: {
            realizacja_id_cwiczenie_planu_id: {
              realizacja_id: r.id,
              cwiczenie_planu_id: ex.cwiczenie_planu_id,
            },
          },
        });
        // nie podnosimy dwa razy – jeśli cel już jest wyższy, zostawiamy
        if (prev && num(prev.ciezar_kg)! >= na) continue;
        await tx.celRealizacji.upsert({
          where: {
            realizacja_id_cwiczenie_planu_id: {
              realizacja_id: r.id,
              cwiczenie_planu_id: ex.cwiczenie_planu_id,
            },
          },
          create: {
            realizacja_id: r.id,
            cwiczenie_planu_id: ex.cwiczenie_planu_id,
            ciezar_kg: na,
            poprzedni_ciezar_kg: target.cel_ciezar_kg,
            zrodlowy_trening_id: id,
          },
          update: {
            ciezar_kg: na,
            poprzedni_ciezar_kg: prev ? prev.ciezar_kg : target.cel_ciezar_kg,
            zrodlowy_trening_id: id,
          },
        });
        progresja.push({
          cwiczenie_planu_id: ex.cwiczenie_planu_id,
          cwiczenie: ex.nazwa_cwiczenia,
          z: target.cel_ciezar_kg,
          na,
        });
      }
      await tx.trening.update({ where: { id }, data: { progresja_zastosowana: new Date() } });
    }
  }

  const exIds = (
    await tx.cwiczenieTreningu.findMany({ where: { trening_id: id }, select: { cwiczenie_id: true } })
  ).map((x) => x.cwiczenie_id);
  await recomputeRecords(tx, ctx.userId, exIds);
  return buildSummary(tx, id, progresja, zaliczono, nowyTydzien, ukonczony);
}

async function buildSummary(
  tx: Tx,
  id: string,
  progresja: FinishSummary["progresja"] | null,
  zaliczono: boolean,
  nowyTydzien: number | null,
  ukonczony: boolean,
): Promise<FinishSummary> {
  const w = serializeWorkout(await tx.trening.findUniqueOrThrow({ where: { id }, include: workoutInclude }));
  const st = workoutStats(w);
  const recs = await tx.rekord.findMany({
    where: { seria: { cwiczenie_treningu: { trening_id: id } } },
    include: { seria: true, cwiczenie: { select: { nazwa: true } } },
    orderBy: { wartosc: "desc" },
  });
  let prog = progresja;
  if (prog === null) {
    const rows = await tx.celRealizacji.findMany({
      where: { zrodlowy_trening_id: id },
      include: { cwiczenie_planu: { include: { cwiczenie: true } } },
    });
    prog = rows.map((r) => ({
      cwiczenie_planu_id: r.cwiczenie_planu_id,
      cwiczenie: r.cwiczenie_planu.cwiczenie.nazwa,
      z: num(r.poprzedni_ciezar_kg) ?? 0,
      na: num(r.ciezar_kg)!,
    }));
  }
  return {
    trening_id: id,
    czas_ms: st.czas_ms,
    cwiczenia: st.cwiczenia,
    serie: st.serie,
    serie_robocze: st.serie_robocze,
    objetosc: st.objetosc,
    nowe_rekordy: recs.map((r) => ({
      cwiczenie: r.cwiczenie.nazwa,
      typ: r.typ,
      wartosc: num(r.wartosc)!,
      ciezar_kg: num(r.seria.ciezar_kg),
      powtorzenia: r.seria.powtorzenia,
      czas_s: r.seria.czas_s,
      seria_id: r.seria_id,
    })),
    progresja: prog,
    zaliczono_dzien: zaliczono,
    nowy_tydzien: nowyTydzien,
    plan_ukonczony: ukonczony,
  };
}

export async function workoutSummary(userId: string, id: string) {
  const t = await prisma.trening.findUnique({ where: { id } });
  if (!t || t.uzytkownik_id !== userId) throw notFound("Nie znaleziono treningu");
  return prisma.$transaction((tx) => buildSummary(tx, id, null, t.zalicza_dzien, null, false));
}

/** Odrzucenie propozycji progresji – przywraca poprzedni ciężar (tylko jeśli progresję spowodował ten trening). */
export async function rejectProgression(userId: string, treningId: string, cwiczeniePlanuId: string) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.trening.findUnique({ where: { id: treningId } });
    if (!t || t.uzytkownik_id !== userId || !t.realizacja_id) throw notFound("Nie znaleziono treningu");
    const c = await tx.celRealizacji.findUnique({
      where: {
        realizacja_id_cwiczenie_planu_id: {
          realizacja_id: t.realizacja_id,
          cwiczenie_planu_id: cwiczeniePlanuId,
        },
      },
    });
    if (!c || c.zrodlowy_trening_id !== treningId)
      throw conflict("nieaktualne", "Ta propozycja jest już nieaktualna");
    if (c.poprzedni_ciezar_kg === null) await tx.celRealizacji.delete({ where: { id: c.id } });
    else
      await tx.celRealizacji.update({
        where: { id: c.id },
        data: { ciezar_kg: c.poprzedni_ciezar_kg, poprzedni_ciezar_kg: null, zrodlowy_trening_id: null },
      });
    return { ok: true };
  });
}

/** Ręczna zmiana celu ciężaru w realizacji (np. korekta propozycji). */
export async function setRealizationTarget(
  userId: string,
  realizacjaId: string,
  cwiczeniePlanuId: string,
  ciezar: number,
) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.realizacjaPlanu.findUnique({ where: { id: realizacjaId } });
    if (!r || r.uzytkownik_id !== userId) throw notFound("Nie znaleziono realizacji");
    const cp = await tx.cwiczeniePlanu.findUnique({
      where: { id: cwiczeniePlanuId },
      include: { dzien: true },
    });
    if (!cp || cp.dzien.plan_id !== r.plan_id) throw notFound("Nie znaleziono ćwiczenia planu");
    await tx.celRealizacji.upsert({
      where: { realizacja_id_cwiczenie_planu_id: { realizacja_id: r.id, cwiczenie_planu_id: cp.id } },
      create: { realizacja_id: r.id, cwiczenie_planu_id: cp.id, ciezar_kg: ciezar },
      update: { ciezar_kg: ciezar, zrodlowy_trening_id: null },
    });
    return { ok: true };
  });
}
