/** Pulpit: plan na dziś, trwający trening i liczba planów. */
import { prisma } from "../db";
import { realizationOverview } from "../realization";

export async function dashboard(userId: string) {
  const realizacja = await realizationOverview(prisma, userId);
  const active = await prisma.trening.findFirst({
    where: { uzytkownik_id: userId, status: "w_toku" },
    select: { id: true, tytul: true, rozpoczeto: true },
  });
  const plans = await prisma.plan.count({
    where: { wlasciciel_id: userId, status: { not: "zarchiwizowany" } },
  });

  return {
    teraz: new Date().toISOString(),
    realizacja,
    aktywny_trening: active
      ? { id: active.id, tytul: active.tytul, rozpoczeto: active.rozpoczeto.toISOString() }
      : null,
    liczba_planow: plans,
  };
}
