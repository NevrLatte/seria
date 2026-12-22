import { describe, expect, it } from "vitest";
import { activatePlan } from "@/server/plans";
import { editWorkout, getWorkout } from "@/server/workouts";
import { exportCsv } from "@/server/stats";
import {
  makePlan,
  makeUser,
  mutation,
  prisma,
  processMutations,
  startForDay,
  strengthExercises,
} from "./helpers";

const ok = (r: { status: string }) => expect(r.status, JSON.stringify(r)).toBe("zastosowano");

describe("Synchronizacja (outbox) – idempotencja i konflikty", () => {
  it("powtórzona mutacja z tym samym client_mutation_id jest duplikatem i nie tworzy drugiego treningu", async () => {
    const u = await makeUser("sync");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5], 50, ex.id);
    const [first] = await processMutations(u.ctx, [s.m]);
    ok(first);
    const [again] = await processMutations(u.ctx, [s.m]);
    expect(again.status).toBe("duplikat");
    expect(await prisma.trening.count({ where: { uzytkownik_id: u.id } })).toBe(1);
    expect(await prisma.mutacjaKlienta.count({ where: { uzytkownik_id: u.id } })).toBe(1);
  });

  it("drugi trening w toku na tym samym koncie → konflikt aktywny_trening_istnieje", async () => {
    const u = await makeUser("aktywny");
    const [ex] = await strengthExercises(1);
    ok((await processMutations(u.ctx, [startForDay(null, 0, null, [5], 50, ex.id).m]))[0]);
    const [r] = await processMutations(u.ctx, [startForDay(null, 0, null, [5], 50, ex.id).m]);
    expect(r.status).toBe("konflikt");
    expect(r.status === "konflikt" && r.blad.code).toBe("aktywny_trening_istnieje");
  });

  it("niepoprawna mutacja (zły typ / brak UUID) jest odrzucana bez zapisu", async () => {
    const u = await makeUser("zle");
    const [r1, r2] = await processMutations(u.ctx, [
      {
        client_mutation_id: crypto.randomUUID(),
        typ: "trening.usun_wszystko",
        czas: new Date().toISOString(),
        dane: {},
      },
      mutation("seria.zmien", { id: "nie-uuid", powtorzenia: 5 }),
    ]);
    expect(r1.status).toBe("odrzucono");
    expect(r2.status).toBe("odrzucono");
    expect(await prisma.mutacjaKlienta.count({ where: { uzytkownik_id: u.id } })).toBe(0);
  });

  it("IDOR: nie można zmienić serii ani odczytać treningu innego użytkownika", async () => {
    const owner = await makeUser("wlasciciel");
    const intruder = await makeUser("intruz");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5], 50, ex.id);
    ok((await processMutations(owner.ctx, [s.m]))[0]);
    const [r] = await processMutations(intruder.ctx, [
      mutation("seria.zmien", { id: s.setIds[0], ciezar_kg: 999 }),
    ]);
    expect(r.status).toBe("odrzucono");
    expect(r.status === "odrzucono" && r.blad.code).toBe("nie_znaleziono");
    const set = await prisma.seria.findUniqueOrThrow({ where: { id: s.setIds[0] } });
    expect(Number(set.ciezar_kg)).toBe(50);
    await expect(getWorkout(intruder.id, s.workoutId)).rejects.toMatchObject({ status: 404 });
    // przejęcie cudzego ID treningu przy starcie
    const [hijack] = await processMutations(intruder.ctx, [
      { ...s.m, client_mutation_id: crypto.randomUUID() },
    ]);
    expect(hijack.status).toBe("odrzucono");
  });

  it("zmiana serii po zakończeniu treningu → konflikt trening_zakonczony", async () => {
    const u = await makeUser("po");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5, 5], 50, ex.id);
    ok((await processMutations(u.ctx, [s.m, s.finish()]))[0]);
    const [r] = await processMutations(u.ctx, [mutation("seria.zmien", { id: s.setIds[0], powtorzenia: 8 })]);
    expect(r.status).toBe("konflikt");
    expect(r.status === "konflikt" && r.blad.code).toBe("trening_zakonczony");
  });
});

describe("Realizacja planu i progresja liniowa", () => {
  it("ukończenie dnia zalicza dzień i podnosi cel o krok progresji – tylko raz na trening", async () => {
    const u = await makeUser("prog");
    const plan = await makePlan(u.id);
    const { realizacja_id } = await activatePlan(u.id, plan.id, { zastap: false, tz: u.ctx.tz });
    const s = startForDay(plan, 0, realizacja_id, [5, 5, 5]);
    const [, fin] = await processMutations(u.ctx, [s.m, s.finish()]);
    ok(fin);
    const sum = (fin as { wynik: { zaliczono_dzien: boolean; progresja: { z: number; na: number }[] } })
      .wynik;
    expect(sum.zaliczono_dzien).toBe(true);
    expect(sum.progresja).toEqual([expect.objectContaining({ z: 60, na: 62.5 })]);

    // ponowne „zakończ” (np. drugie urządzenie, nowa mutacja) nie podnosi celu drugi raz
    const [again] = await processMutations(u.ctx, [s.finish()]);
    ok(again);
    const cel = await prisma.celRealizacji.findFirstOrThrow({ where: { realizacja_id } });
    expect(Number(cel.ciezar_kg)).toBe(62.5);
    const t = await prisma.trening.findUniqueOrThrow({ where: { id: s.workoutId } });
    expect(t.progresja_zastosowana).not.toBeNull();
  });

  it("niewykonanie wszystkich serii roboczych nie daje progresji; nieodhaczone serie są usuwane", async () => {
    const u = await makeUser("brakprog");
    const plan = await makePlan(u.id);
    const { realizacja_id } = await activatePlan(u.id, plan.id, { zastap: false, tz: u.ctx.tz });
    const s = startForDay(plan, 0, realizacja_id, [5, 5, null]);
    const [, fin] = await processMutations(u.ctx, [s.m, s.finish()]);
    ok(fin);
    expect((fin as { wynik: { progresja: unknown[]; zaliczono_dzien: boolean } }).wynik.progresja).toEqual(
      [],
    );
    expect((fin as { wynik: { zaliczono_dzien: boolean } }).wynik.zaliczono_dzien).toBe(true);
    expect(await prisma.seria.count({ where: { cwiczenie_treningu: { trening_id: s.workoutId } } })).toBe(2);
    expect(await prisma.celRealizacji.count({ where: { realizacja_id } })).toBe(0);
  });

  it("brak kroku progresji w planie → cel się nie zmienia", async () => {
    const u = await makeUser("bezkroku");
    const plan = await makePlan(u.id, { krok: null });
    const { realizacja_id } = await activatePlan(u.id, plan.id, { zastap: false, tz: u.ctx.tz });
    const s = startForDay(plan, 0, realizacja_id, [5, 5, 5]);
    await processMutations(u.ctx, [s.m, s.finish()]);
    expect(await prisma.celRealizacji.count({ where: { realizacja_id } })).toBe(0);
  });

  it("zaliczenie wszystkich dni przechodzi do kolejnego tygodnia, a ostatni tydzień kończy plan", async () => {
    const u = await makeUser("tydzien");
    const plan = await makePlan(u.id, { tygodnie: 2 });
    const { realizacja_id } = await activatePlan(u.id, plan.id, { zastap: false, tz: u.ctx.tz });
    const run = async (day: number) => {
      const s = startForDay(plan, day, realizacja_id, [5, 5, 5]);
      const [, fin] = await processMutations(u.ctx, [s.m, s.finish()]);
      ok(fin);
      return (
        fin as { wynik: { zaliczono_dzien: boolean; nowy_tydzien: number | null; plan_ukonczony: boolean } }
      ).wynik;
    };
    expect(await run(0)).toMatchObject({ zaliczono_dzien: true, nowy_tydzien: null });
    // ten sam dzień drugi raz w tym tygodniu nie zalicza się ponownie
    expect(await run(0)).toMatchObject({ zaliczono_dzien: false });
    expect(await run(1)).toMatchObject({ zaliczono_dzien: true, nowy_tydzien: 2 });
    await run(0);
    expect(await run(1)).toMatchObject({ zaliczono_dzien: true, plan_ukonczony: true });
    const r = await prisma.realizacjaPlanu.findUniqueOrThrow({ where: { id: realizacja_id } });
    expect(r.aktywna).toBe(false);
    expect(r.powod_zakonczenia).toBe("ukonczona");
  });

  it("tylko jedna aktywna realizacja: aktywacja drugiego planu wymaga potwierdzenia (zastap)", async () => {
    const u = await makeUser("realizacja");
    const p1 = await makePlan(u.id);
    const p2 = await makePlan(u.id);
    await activatePlan(u.id, p1.id, { zastap: false, tz: u.ctx.tz });
    await expect(activatePlan(u.id, p2.id, { zastap: false, tz: u.ctx.tz })).rejects.toMatchObject({
      status: 409,
      code: "aktywna_realizacja",
    });
    await activatePlan(u.id, p2.id, { zastap: true, tz: u.ctx.tz });
    const active = await prisma.realizacjaPlanu.findMany({ where: { uzytkownik_id: u.id, aktywna: true } });
    expect(active.map((r) => r.plan_id)).toEqual([p2.id]);
    const old = await prisma.realizacjaPlanu.findFirstOrThrow({
      where: { uzytkownik_id: u.id, plan_id: p1.id },
    });
    expect(old.powod_zakonczenia).toBe("zastapiona");
  });

  it("nie można aktywować cudzego planu", async () => {
    const a = await makeUser("planA");
    const b = await makeUser("planB");
    const p = await makePlan(a.id);
    await expect(activatePlan(b.id, p.id, { zastap: false, tz: "Europe/Warsaw" })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("Historia: korekta treningu, rekordy, eksport", () => {
  it("edycja z nieaktualną wersją → konflikt_wersji; poprawna edycja przelicza rekordy", async () => {
    const u = await makeUser("edycja");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5], 100, ex.id);
    await processMutations(u.ctx, [s.m, s.finish()]);
    const w = await getWorkout(u.id, s.workoutId);
    const rec = await prisma.rekord.findFirstOrThrow({
      where: { uzytkownik_id: u.id, cwiczenie_id: ex.id, typ: "e1rm" },
    });
    expect(Number(rec.wartosc)).toBeCloseTo(100 * (1 + 5 / 30), 2);

    const input = {
      wersja: w.wersja,
      tytul: w.tytul,
      notatki: null,
      rozpoczeto: w.rozpoczeto,
      zakonczono: w.zakonczono!,
      cwiczenia: w.cwiczenia.map((c) => ({
        id: c.id,
        notatka: null,
        serie: c.serie.map((x) => ({
          id: x.id,
          typ: x.typ,
          ciezar_kg: 120,
          powtorzenia: 5,
          czas_s: null,
          rpe: null,
        })),
      })),
    };
    await expect(editWorkout(u.id, s.workoutId, { ...input, wersja: w.wersja - 1 })).rejects.toMatchObject({
      status: 409,
      code: "konflikt_wersji",
    });
    const other = await makeUser("edycja-intruz");
    await expect(editWorkout(other.id, s.workoutId, input)).rejects.toMatchObject({ status: 404 });

    const edited = await editWorkout(u.id, s.workoutId, input);
    expect(edited.wersja).toBe(w.wersja + 1);
    const rec2 = await prisma.rekord.findFirstOrThrow({
      where: { uzytkownik_id: u.id, cwiczenie_id: ex.id, typ: "e1rm" },
    });
    expect(Number(rec2.wartosc)).toBeCloseTo(120 * (1 + 5 / 30), 2);
    const audit = await prisma.dziennikZdarzen.count({
      where: { akcja: "korekta_treningu", obiekt_id: s.workoutId },
    });
    expect(audit).toBe(1);
  });

  it("eksport CSV: tylko własne wykonane serie, separator ;, przecinek dziesiętny, ochrona przed formułami", async () => {
    const u = await makeUser("csv");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5, null], 62.5, ex.id);
    s.m.dane = { ...(s.m.dane as object), tytul: '=HYPERLINK("x")' };
    await processMutations(u.ctx, [s.m, s.finish()]);
    const csv = await exportCsv(u.id, "Europe/Warsaw", {});
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("62,5");
    expect(lines[1]).not.toMatch(/;=HYPERLINK/);
    const stranger = await makeUser("csv-pusty");
    expect((await exportCsv(stranger.id, "Europe/Warsaw", {})).trim().split("\r\n")).toHaveLength(1);
  });
});
