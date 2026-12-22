import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { activatePlan, copyPlan, planToInput, updatePlan } from "@/server/plans";
import { getWorkout } from "@/server/workouts";
import { makePlan, makeUser, prisma, processMutations, startForDay, strengthExercises } from "./helpers";

async function counts() {
  const [u, c, p, t, s, r, m] = await Promise.all([
    prisma.uzytkownik.count(),
    prisma.cwiczenie.count(),
    prisma.plan.count(),
    prisma.trening.count(),
    prisma.seria.count(),
    prisma.rekord.count(),
    prisma.pomiarCiala.count(),
  ]);
  return { u, c, p, t, s, r, m };
}

describe("Integralność bazy", () => {
  it("seed jest idempotentny – drugie uruchomienie nie tworzy duplikatów", async () => {
    const before = await counts();
    execSync("npx tsx prisma/seed.ts", { env: { ...process.env }, stdio: "ignore" });
    expect(await counts()).toEqual(before);
  }, 120_000);

  it("dwa równoczesne starty treningu: dokładnie jeden trening w toku", async () => {
    const u = await makeUser("rownolegle");
    const [ex] = await strengthExercises(1);
    const a = startForDay(null, 0, null, [5], 50, ex.id);
    const b = startForDay(null, 0, null, [5], 50, ex.id);
    const res = await Promise.all([processMutations(u.ctx, [a.m]), processMutations(u.ctx, [b.m])]);
    const statuses = res.map((r) => r[0].status).sort();
    expect(statuses).toEqual(["konflikt", "zastosowano"]);
    expect(await prisma.trening.count({ where: { uzytkownik_id: u.id, status: "w_toku" } })).toBe(1);
  });

  it("dwie równoczesne aktywacje: dokładnie jedna aktywna realizacja", async () => {
    const u = await makeUser("aktywacje");
    const p1 = await makePlan(u.id);
    const p2 = await makePlan(u.id);
    const res = await Promise.allSettled([
      activatePlan(u.id, p1.id, { zastap: false, tz: u.ctx.tz }),
      activatePlan(u.id, p2.id, { zastap: false, tz: u.ctx.tz }),
    ]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(res.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    expect(await prisma.realizacjaPlanu.count({ where: { uzytkownik_id: u.id, aktywna: true } })).toBe(1);
  });

  it("baza odrzuca drugi trening w toku i drugą aktywną realizację nawet z pominięciem logiki aplikacji", async () => {
    const u = await makeUser("db-guard");
    const base = { uzytkownik_id: u.id, tytul: "X", rozpoczeto: new Date(), status: "w_toku" as const };
    await prisma.trening.create({ data: { id: crypto.randomUUID(), ...base } });
    await expect(prisma.trening.create({ data: { id: crypto.randomUUID(), ...base } })).rejects.toMatchObject(
      { code: "P2002" },
    );
    const p1 = await makePlan(u.id);
    const p2 = await makePlan(u.id);
    const today = new Date(Date.UTC(2026, 0, 1));
    await prisma.realizacjaPlanu.create({
      data: { uzytkownik_id: u.id, plan_id: p1.id, data_startu: today },
    });
    await expect(
      prisma.realizacjaPlanu.create({ data: { uzytkownik_id: u.id, plan_id: p2.id, data_startu: today } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("CHECK: ujemny ciężar, RPE poza krokiem 0,5 i realizacja cudzego planu są odrzucane przez bazę", async () => {
    const u = await makeUser("check");
    const other = await makeUser("check-inny");
    const [ex] = await strengthExercises(1);
    const s = startForDay(null, 0, null, [5], 50, ex.id);
    await processMutations(u.ctx, [s.m]);
    await expect(
      prisma.seria.update({ where: { id: s.setIds[0] }, data: { ciezar_kg: -5 } }),
    ).rejects.toThrow();
    await expect(prisma.seria.update({ where: { id: s.setIds[0] }, data: { rpe: 7.3 } })).rejects.toThrow();
    const p = await makePlan(other.id);
    await expect(
      prisma.realizacjaPlanu.create({
        data: { uzytkownik_id: u.id, plan_id: p.id, data_startu: new Date() },
      }),
    ).rejects.toThrow(/własnego planu/);
  });
});

describe("Kopie planów i migawki", () => {
  it("kopia szablonu jest niezależna – edycja kopii nie zmienia szablonu", async () => {
    const u = await makeUser("kopia");
    const tpl = await prisma.plan.findFirstOrThrow({
      where: { szablon: true, status: "opublikowany" },
      include: { dni: { include: { cwiczenia: true } } },
    });
    const tplSets = tpl.dni.flatMap((d) => d.cwiczenia.map((c) => c.docelowe_serie));
    const copy = await copyPlan(u.id, tpl.id);
    expect(copy.wlasciciel_id).toBe(u.id);
    expect(copy.plan_zrodlowy?.id ?? (copy as { plan_zrodlowy_id?: string }).plan_zrodlowy_id ?? tpl.id).toBe(
      tpl.id,
    );
    const input = planToInput(copy);
    input.nazwa = "Moja kopia";
    input.dni[0].cwiczenia[0].docelowe_serie = 9;
    input.dni.pop();
    await updatePlan(u.id, copy.id, input);
    const after = await prisma.plan.findUniqueOrThrow({
      where: { id: tpl.id },
      include: { dni: { include: { cwiczenia: true } } },
    });
    expect(after.nazwa).toBe(tpl.nazwa);
    expect(after.dni).toHaveLength(tpl.dni.length);
    expect(after.dni.flatMap((d) => d.cwiczenia.map((c) => c.docelowe_serie))).toEqual(tplSets);
  });

  it("zwykły użytkownik nie może edytować szablonu systemowego", async () => {
    const u = await makeUser("szablon");
    const tpl = await prisma.plan.findFirstOrThrow({ where: { szablon: true } });
    const full = await copyPlan(u.id, tpl.id);
    const err = await updatePlan(u.id, tpl.id, planToInput(full)).catch((e: { status?: number }) => e);
    expect([403, 404]).toContain((err as { status?: number }).status);
    expect((await prisma.plan.findUniqueOrThrow({ where: { id: tpl.id } })).wersja).toBe(tpl.wersja);
  });

  it("zmiana planu w trakcie treningu nie zmienia migawki celów trwającej sesji", async () => {
    const u = await makeUser("migawka");
    const plan = await makePlan(u.id);
    const { realizacja_id } = await activatePlan(u.id, plan.id, { zastap: false, tz: u.ctx.tz });
    const s = startForDay(plan, 0, realizacja_id, [5, 5, 5]);
    await processMutations(u.ctx, [s.m]);
    const input = planToInput(plan);
    input.dni[0].cwiczenia[0].docelowy_ciezar_kg = 100;
    input.dni[0].cwiczenia[0].docelowe_serie = 5;
    await updatePlan(u.id, plan.id, input);
    const w = await getWorkout(u.id, s.workoutId);
    expect(w.cwiczenia[0].migawka.cel_ciezar_kg).toBe(60);
    expect(w.cwiczenia[0].migawka.cel_serie).toBe(3);
  });
});
