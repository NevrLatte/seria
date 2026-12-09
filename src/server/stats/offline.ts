/** Pakiet offline: dane potrzebne do rozpoczęcia i prowadzenia treningu bez sieci. */
import { prisma } from "../db";
import { num } from "../http";
import { realizationOverview } from "../realization";
import { serializeWorkout, workoutInclude } from "../workouts";

export async function offlinePackage(userId: string) {
  const [realizacja, exercises, active] = await Promise.all([
    realizationOverview(prisma, userId),
    prisma.cwiczenie.findMany({
      where: {
        OR: [{ status: "opublikowane" }, { autor_id: userId, status: { in: ["oczekuje", "szkic"] } }],
      },
      include: { sprzet: true, grupa_dominujaca: true },
      orderBy: { nazwa: "asc" },
    }),
    prisma.trening.findFirst({ where: { uzytkownik_id: userId, status: "w_toku" }, include: workoutInclude }),
  ]);
  // ostatnie wyniki: najnowszy ukończony trening z danym ćwiczeniem
  const last = await prisma.cwiczenieTreningu.findMany({
    where: { trening: { uzytkownik_id: userId, status: "ukonczony" } },
    include: {
      serie: { where: { wykonano: { not: null } }, orderBy: { numer: "asc" } },
      trening: { select: { rozpoczeto: true } },
    },
    orderBy: { trening: { rozpoczeto: "desc" } },
    take: 400,
  });
  const ostatnie: Record<
    string,
    {
      data: string;
      serie: {
        numer: number;
        typ: string;
        ciezar_kg: number | null;
        powtorzenia: number | null;
        czas_s: number | null;
      }[];
    }
  > = {};
  for (const c of last) {
    if (ostatnie[c.cwiczenie_id] || c.serie.length === 0) continue;
    ostatnie[c.cwiczenie_id] = {
      data: c.trening.rozpoczeto.toISOString(),
      serie: c.serie.map((s) => ({
        numer: s.numer,
        typ: s.typ,
        ciezar_kg: num(s.ciezar_kg),
        powtorzenia: s.powtorzenia,
        czas_s: s.czas_s,
      })),
    };
  }
  return {
    wersja_pakietu: 1,
    wygenerowano: new Date().toISOString(),
    realizacja,
    cwiczenia: exercises.map((e) => ({
      id: e.id,
      nazwa: e.nazwa,
      slug: e.slug,
      typ_pomiaru: e.typ_pomiaru,
      tryb_obciazenia: e.tryb_obciazenia,
      jednostronne: e.jednostronne,
      poziom: e.poziom,
      sprzet: e.sprzet.nazwa,
      grupa: e.grupa_dominujaca?.nazwa ?? null,
      technika: e.technika ? e.technika.split("\n").filter(Boolean) : [],
      status: e.status,
    })),
    ostatnie_wyniki: ostatnie,
    aktywny_trening: active ? serializeWorkout(active) : null,
  };
}

export type OfflinePackage = Awaited<ReturnType<typeof offlinePackage>>;
