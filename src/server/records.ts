import type { TypRekordu } from "@prisma/client";
import type { Tx } from "./db";
import { num } from "./http";
import { replayRecords, type ChronoSet, type TypPomiaru } from "@/lib/metrics";

/**
 * Deterministyczne przeliczenie rekordów osobistych użytkownika dla wskazanych ćwiczeń.
 * Źródło: wyłącznie ukończone treningi, wykonane serie robocze. Wynik jest idempotentny –
 * istniejące zdarzenia o tym samym (typ, seria) zostają, zbędne są usuwane, brakujące dodawane.
 */
export async function recomputeRecords(tx: Tx, userId: string, exerciseIds: string[]) {
  const unique = [...new Set(exerciseIds)];
  for (const cwiczenieId of unique) {
    const rows = await tx.seria.findMany({
      where: {
        wykonano: { not: null },
        typ: "robocza",
        cwiczenie_treningu: {
          cwiczenie_id: cwiczenieId,
          trening: { uzytkownik_id: userId, status: "ukonczony" },
        },
      },
      include: {
        cwiczenie_treningu: { include: { trening: { select: { rozpoczeto: true, zakonczono: true } } } },
      },
    });
    const ex = await tx.cwiczenie.findUnique({ where: { id: cwiczenieId }, select: { typ_pomiaru: true } });
    if (!ex) continue;
    const sets: (ChronoSet & { typPomiaru: TypPomiaru })[] = rows.map((s) => ({
      id: s.id,
      numer: s.numer,
      typ: s.typ,
      ciezar_kg: num(s.ciezar_kg),
      powtorzenia: s.powtorzenia,
      czas_s: s.czas_s,
      wykonano: s.wykonano,
      // chronologia: moment wykonania serii (ograniczony do ram treningu)
      at: clampToWorkout(
        s.wykonano!,
        s.cwiczenie_treningu.trening.rozpoczeto,
        s.cwiczenie_treningu.trening.zakonczono,
      ),
      typPomiaru: s.cwiczenie_treningu.typ_pomiaru,
    }));
    // typ pomiaru z migawki treningu; serie innego typu niż obecny (po zmianie definicji) są pomijane
    const events = replayRecords(
      sets.filter((s) => s.typPomiaru === ex.typ_pomiaru),
      ex.typ_pomiaru,
    );
    const existing = await tx.rekord.findMany({
      where: { uzytkownik_id: userId, cwiczenie_id: cwiczenieId },
    });
    const key = (typ: string, seria: string) => `${typ}|${seria}`;
    const wanted = new Map(events.map((e) => [key(e.typ, e.seria_id), e]));
    const toDelete = existing.filter((r) => {
      const w = wanted.get(key(r.typ, r.seria_id));
      return (
        !w ||
        Math.abs(num(r.wartosc)! - w.wartosc) > 1e-4 ||
        r.ustanowiono.getTime() !== w.ustanowiono.getTime()
      );
    });
    if (toDelete.length) await tx.rekord.deleteMany({ where: { id: { in: toDelete.map((r) => r.id) } } });
    const keep = new Set(existing.filter((r) => !toDelete.includes(r)).map((r) => key(r.typ, r.seria_id)));
    const toCreate = events.filter((e) => !keep.has(key(e.typ, e.seria_id)));
    if (toCreate.length)
      await tx.rekord.createMany({
        data: toCreate.map((e) => ({
          uzytkownik_id: userId,
          cwiczenie_id: cwiczenieId,
          seria_id: e.seria_id,
          typ: e.typ as TypRekordu,
          wartosc: e.wartosc,
          ustanowiono: e.ustanowiono,
        })),
        skipDuplicates: true,
      });
  }
}

function clampToWorkout(at: Date, start: Date, end: Date | null): Date {
  if (at < start) return start;
  if (end && at > end) return end;
  return at;
}

/** Najlepsza podstawa do obliczeń procentowych: prawdziwy 1RM (jeśli jest), w przeciwnym razie e1RM. */
export async function oneRmBasis(tx: Tx, userId: string, exerciseIds: string[]) {
  const recs = await tx.rekord.groupBy({
    by: ["cwiczenie_id", "typ"],
    where: { uzytkownik_id: userId, cwiczenie_id: { in: exerciseIds }, typ: { in: ["jeden_rm", "e1rm"] } },
    _max: { wartosc: true },
  });
  const out = new Map<string, { wartosc: number; zrodlo: "1rm" | "e1rm" }>();
  for (const id of exerciseIds) {
    const one = recs.find((r) => r.cwiczenie_id === id && r.typ === "jeden_rm")?._max.wartosc;
    const e = recs.find((r) => r.cwiczenie_id === id && r.typ === "e1rm")?._max.wartosc;
    if (one) out.set(id, { wartosc: num(one)!, zrodlo: "1rm" });
    else if (e) out.set(id, { wartosc: num(e)!, zrodlo: "e1rm" });
  }
  return out;
}
