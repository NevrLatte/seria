import { NextResponse } from "next/server";
import { api, num } from "@/server/http";
import { prisma } from "@/server/db";
import { publicUser } from "@/server/auth";
import { serializeWorkout, workoutInclude } from "@/server/workouts";
import { planInclude, serializePlan } from "@/server/plans";

/** Eksport wszystkich danych użytkownika (JSON). */
export const GET = api.user(async ({ session }) => {
  const uid = session.user.id;
  const [workouts, plans, measurements, records] = await Promise.all([
    prisma.trening.findMany({
      where: { uzytkownik_id: uid },
      include: workoutInclude,
      orderBy: { rozpoczeto: "asc" },
    }),
    prisma.plan.findMany({ where: { wlasciciel_id: uid }, include: planInclude }),
    prisma.pomiarCiala.findMany({ where: { uzytkownik_id: uid }, orderBy: { data_pomiaru: "asc" } }),
    prisma.rekord.findMany({
      where: { uzytkownik_id: uid },
      include: { cwiczenie: { select: { nazwa: true } } },
    }),
  ]);
  const data = {
    wygenerowano: new Date().toISOString(),
    konto: publicUser(session.user),
    plany: plans.map(serializePlan),
    treningi: workouts.map(serializeWorkout),
    pomiary: measurements.map((m) => ({
      data: m.data_pomiaru.toISOString().slice(0, 10),
      masa_kg: num(m.masa_kg),
      tkanka_tluszczowa_proc: num(m.tkanka_tluszczowa_proc),
    })),
    rekordy: records.map((r) => ({
      cwiczenie: r.cwiczenie.nazwa,
      typ: r.typ,
      wartosc: num(r.wartosc),
      ustanowiono: r.ustanowiono.toISOString(),
    })),
  };
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="seria-moje-dane.json"',
    },
  });
});
