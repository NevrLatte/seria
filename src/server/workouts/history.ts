/** Odczyt treningów oraz korekta i usuwanie ukończonych treningów w historii. */
import { prisma, type Tx } from "../db";
import { ApiError, conflict, notFound } from "../errors";
import { audit } from "../audit";
import { recomputeRecords } from "../records";
import { serializeWorkout, workoutInclude, workoutStats } from "./dto";
import { renumberExercises, validateDoneSet } from "./helpers";

export async function getWorkout(userId: string, id: string) {
  const t = await prisma.trening.findUnique({ where: { id }, include: workoutInclude });
  if (!t || t.uzytkownik_id !== userId) throw notFound("Nie znaleziono treningu");
  const w = serializeWorkout(t);
  const recs = await prisma.rekord.findMany({
    where: { seria: { cwiczenie_treningu: { trening_id: id } } },
    select: { seria_id: true, typ: true },
  });
  return { ...w, statystyki: workoutStats(w), rekordy: recs };
}

export async function getActiveWorkout(userId: string) {
  const t = await prisma.trening.findFirst({
    where: { uzytkownik_id: userId, status: "w_toku" },
    include: workoutInclude,
  });
  return t ? serializeWorkout(t) : null;
}

export interface HistoryEditInput {
  wersja: number;
  tytul: string;
  notatki: string | null;
  rozpoczeto: string;
  zakonczono: string;
  cwiczenia: {
    id: string;
    notatka: string | null;
    serie: {
      id?: string;
      typ: "rozgrzewkowa" | "robocza";
      ciezar_kg: number | null;
      powtorzenia: number | null;
      czas_s: number | null;
      rpe: number | null;
    }[];
  }[];
}

/** Korekta ukończonego treningu: walidacja, przeliczenie rekordów, audyt. Realizacja planu nie jest cofana. */
export async function editWorkout(userId: string, id: string, d: HistoryEditInput) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.trening.findUnique({
      where: { id },
      include: { cwiczenia: { include: { serie: true } } },
    });
    if (!t || t.uzytkownik_id !== userId) throw notFound("Nie znaleziono treningu");
    if (t.status === "w_toku") throw conflict("w_toku", "Trwający trening edytuj na ekranie treningu");
    if (d.wersja !== t.wersja)
      throw conflict("konflikt_wersji", "Trening został zmieniony w międzyczasie. Odśwież widok.");
    const start = new Date(d.rozpoczeto);
    const end = new Date(d.zakonczono);
    if (!(end >= start))
      throw new ApiError(400, "niepoprawne_dane", "Zakończenie nie może być wcześniejsze niż rozpoczęcie", {
        zakonczono: "Niepoprawna data",
      });
    if (end.getTime() - start.getTime() > 24 * 3600_000)
      throw new ApiError(400, "niepoprawne_dane", "Trening nie może trwać dłużej niż 24 h", {
        zakonczono: "Za długo",
      });
    if (end.getTime() > Date.now() + 5 * 60_000)
      throw new ApiError(400, "niepoprawne_dane", "Data zakończenia jest w przyszłości", {
        zakonczono: "Data w przyszłości",
      });
    const keepEx = new Set(d.cwiczenia.map((c) => c.id));
    for (const ex of t.cwiczenia)
      if (!keepEx.has(ex.id)) await tx.cwiczenieTreningu.delete({ where: { id: ex.id } });
    for (const c of d.cwiczenia) {
      const ex = t.cwiczenia.find((e) => e.id === c.id);
      if (!ex) throw notFound("Nie znaleziono ćwiczenia treningu");
      await tx.cwiczenieTreningu.update({
        where: { id: ex.id },
        data: { notatka: c.notatka, wersja: { increment: 1 } },
      });
      await tx.seria.deleteMany({
        where: {
          cwiczenie_treningu_id: ex.id,
          id: { notIn: c.serie.map((s) => s.id).filter((x): x is string => !!x) },
        },
      });
      await tx.$executeRaw`UPDATE serie SET numer = numer + 1000 WHERE cwiczenie_treningu_id = ${ex.id}::uuid`;
      for (const [i, s] of c.serie.entries()) {
        const asDone = { ...s, wykonano: "x" };
        validateDoneSet(asDone, ex.typ_pomiaru);
        const prev = s.id ? ex.serie.find((x) => x.id === s.id) : undefined;
        const wykonano =
          prev?.wykonano && prev.wykonano >= start && prev.wykonano <= end ? prev.wykonano : end;
        const data = {
          numer: i + 1,
          typ: s.typ,
          ciezar_kg: ex.typ_pomiaru === "czas" ? null : s.ciezar_kg,
          powtorzenia: ex.typ_pomiaru === "czas" ? null : s.powtorzenia,
          czas_s: ex.typ_pomiaru === "czas" ? s.czas_s : null,
          rpe: s.rpe,
          wykonano,
        };
        if (prev)
          await tx.seria.update({ where: { id: prev.id }, data: { ...data, wersja: { increment: 1 } } });
        else
          await tx.seria.create({ data: { ...data, id: crypto.randomUUID(), cwiczenie_treningu_id: ex.id } });
      }
    }
    await renumberExercises(tx, id);
    const remaining = await tx.seria.count({ where: { cwiczenie_treningu: { trening_id: id } } });
    if (remaining === 0 && t.status === "ukonczony")
      throw new ApiError(
        400,
        "brak_serii",
        "Ukończony trening musi mieć co najmniej jedną serię – usuń trening zamiast tego.",
      );
    await tx.trening.update({
      where: { id },
      data: {
        tytul: d.tytul,
        notatki: d.notatki,
        rozpoczeto: start,
        zakonczono: end,
        wersja: { increment: 1 },
      },
    });
    await recomputeRecords(
      tx,
      userId,
      t.cwiczenia.map((c) => c.cwiczenie_id),
    );
    await audit(tx, {
      wykonawca_id: userId,
      akcja: "korekta_treningu",
      typ_obiektu: "trening",
      obiekt_id: id,
      dane: { zalicza_dzien: t.zalicza_dzien, tydzien: t.tydzien_realizacji },
    });
    return getWorkoutTx(tx, id);
  });
}

async function getWorkoutTx(tx: Tx, id: string) {
  const w = serializeWorkout(await tx.trening.findUniqueOrThrow({ where: { id }, include: workoutInclude }));
  return { ...w, statystyki: workoutStats(w) };
}

export async function deleteWorkout(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.trening.findUnique({
      where: { id },
      include: { cwiczenia: { select: { cwiczenie_id: true } } },
    });
    if (!t || t.uzytkownik_id !== userId) throw notFound("Nie znaleziono treningu");
    if (t.status === "w_toku")
      throw conflict("w_toku", "Trwający trening zakończ lub przerwij na ekranie treningu");
    await tx.trening.delete({ where: { id } });
    await recomputeRecords(
      tx,
      userId,
      t.cwiczenia.map((c) => c.cwiczenie_id),
    );
    // zaliczony dzień cyklu nie jest cofany – odnotowujemy korektę
    await audit(tx, {
      wykonawca_id: userId,
      akcja: "usuniecie_treningu",
      typ_obiektu: "trening",
      obiekt_id: id,
      dane: {
        tytul: t.tytul,
        zalicza_dzien: t.zalicza_dzien,
        tydzien: t.tydzien_realizacji,
        realizacja_id: t.realizacja_id,
      },
    });
    return { ok: true, korekta_cyklu: t.zalicza_dzien };
  });
}
