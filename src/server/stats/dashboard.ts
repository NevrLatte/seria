/** Pulpit: plan na dziś i liczba planów. */
import { prisma } from "../db";
import { realizationOverview } from "../realization";

export async function dashboard(userId: string) {
  const realizacja = await realizationOverview(prisma, userId);
  const plans = await prisma.plan.count({
    where: { wlasciciel_id: userId, status: { not: "zarchiwizowany" } },
  });
  return { teraz: new Date().toISOString(), realizacja, liczba_planow: plans };
}
