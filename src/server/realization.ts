import type { Tx } from "./db";
import { num } from "./http";
import { planInclude } from "./plans";
import { oneRmBasis } from "./records";
import { resolveTarget, type ResolvedTarget } from "@/lib/metrics";
import { formatKg } from "@/lib/format";

export interface RealizationDay {
  id: string;
  nazwa: string;
  kolejnosc: number;
  wykonany: boolean;
  szacowany_czas_min: number;
  cwiczenia: {
    cwiczenie_planu_id: string;
    cwiczenie_id: string;
    nazwa: string;
    slug: string;
    typ_pomiaru: "ciezar_powtorzenia" | "powtorzenia" | "czas";
    tryb_obciazenia: "calkowity" | "para" | "masa_ciala";
    jednostronne: boolean;
    cel: ResolvedTarget;
  }[];
}

export interface RealizationDTO {
  id: string;
  plan_id: string;
  plan_nazwa: string;
  biezacy_tydzien: number;
  liczba_tygodni: number;
  krok_progresji_kg: number | null;
  data_startu: string;
  nastepny_dzien_id: string | null;
  dni: RealizationDay[];
}

/** Aktywna realizacja z celami rozwiązanymi dla bieżącego tygodnia (periodyzacja, progresja, % 1RM). */
export async function realizationOverview(tx: Tx, userId: string): Promise<RealizationDTO | null> {
  const r = await tx.realizacjaPlanu.findFirst({
    where: { uzytkownik_id: userId, aktywna: true },
    include: { plan: { include: planInclude }, cele: true },
  });
  if (!r) return null;
  const done = await tx.trening.findMany({
    where: { realizacja_id: r.id, tydzien_realizacji: r.biezacy_tydzien, zalicza_dzien: true },
    select: { dzien_planu_id: true },
  });
  const doneDays = new Set(done.map((d) => d.dzien_planu_id));
  const exIds = r.plan.dni.flatMap((d) => d.cwiczenia.map((c) => c.cwiczenie_id));
  const basis = await oneRmBasis(tx, userId, exIds);
  const progression = new Map(r.cele.map((c) => [c.cwiczenie_planu_id, num(c.ciezar_kg)]));
  const dni: RealizationDay[] = r.plan.dni.map((d) => {
    const cw = d.cwiczenia.map((c) => {
      const week = c.tygodnie.find((t) => t.tydzien === r.biezacy_tydzien) ?? null;
      const cel = resolveTarget(
        {
          docelowe_serie: c.docelowe_serie,
          docelowe_powtorzenia: c.docelowe_powtorzenia,
          docelowy_ciezar_kg: num(c.docelowy_ciezar_kg),
          procent_1rm: num(c.procent_1rm),
          docelowy_czas_s: c.docelowy_czas_s,
          przerwa_s: c.przerwa_s,
        },
        week
          ? {
              docelowe_serie: week.docelowe_serie,
              docelowe_powtorzenia: week.docelowe_powtorzenia,
              docelowy_ciezar_kg: num(week.docelowy_ciezar_kg),
              procent_1rm: num(week.procent_1rm),
              docelowy_czas_s: week.docelowy_czas_s,
              przerwa_s: week.przerwa_s,
            }
          : null,
        {
          typ_pomiaru: c.cwiczenie.typ_pomiaru,
          tryb: c.cwiczenie.tryb_obciazenia,
          progresjaKg: progression.get(c.id) ?? null,
          oneRm: basis.get(c.cwiczenie_id) ?? null,
          fmtKg: (n) => formatKg(n),
        },
      );
      return {
        cwiczenie_planu_id: c.id,
        cwiczenie_id: c.cwiczenie_id,
        nazwa: c.cwiczenie.nazwa,
        slug: c.cwiczenie.slug,
        typ_pomiaru: c.cwiczenie.typ_pomiaru,
        tryb_obciazenia: c.cwiczenie.tryb_obciazenia,
        jednostronne: c.cwiczenie.jednostronne,
        cel,
      };
    });
    const sec = cw.reduce((a, c) => a + c.cel.serie * ((c.cel.czas_s ?? 40) + c.cel.przerwa_s), 0);
    return {
      id: d.id,
      nazwa: d.nazwa,
      kolejnosc: d.kolejnosc,
      wykonany: doneDays.has(d.id),
      szacowany_czas_min: r.plan.szacowany_czas_min ?? Math.max(5, Math.round(sec / 60 / 5) * 5),
      cwiczenia: cw,
    };
  });
  const next = dni.find((d) => !d.wykonany) ?? null;
  return {
    id: r.id,
    plan_id: r.plan_id,
    plan_nazwa: r.plan.nazwa,
    biezacy_tydzien: r.biezacy_tydzien,
    liczba_tygodni: r.plan.liczba_tygodni,
    krok_progresji_kg: num(r.plan.krok_progresji_kg),
    data_startu: r.data_startu.toISOString().slice(0, 10),
    nastepny_dzien_id: next?.id ?? null,
    dni,
  };
}
