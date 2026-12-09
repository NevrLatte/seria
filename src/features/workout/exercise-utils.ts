/** Funkcje pomocnicze ćwiczenia w trwającym treningu (cel, poprzednie wyniki, postęp, walidacja serii). */
import { formatLoad, formatNumber, formatSeconds } from "@/lib/format";
import type { LocalWorkout } from "@/lib/offline/db";
import { targetText } from "@/lib/target";
import type { OfflinePackage } from "@/lib/types";

export type Ex = LocalWorkout["cwiczenia"][number];
export type SetRow = Ex["serie"][number];
export type Last = OfflinePackage["ostatnie_wyniki"][string] | undefined;

export function exTarget(ex: Ex) {
  const m = ex.migawka;
  return targetText(
    {
      serie: m.cel_serie ?? ex.serie.filter((s) => s.typ === "robocza").length,
      powtorzenia: m.cel_powtorzenia,
      czas_s: m.cel_czas_s,
      ciezar_kg: m.cel_ciezar_kg,
      procent_1rm: m.cel_procent_1rm,
      wymaga_referencji: false,
    },
    m.typ_pomiaru,
    m.tryb_obciazenia,
  );
}

export function lastSummary(last: Last, typ: string, tryb: string) {
  if (!last) return null;
  const w = last.serie.filter((s) => s.typ === "robocza");
  if (!w.length) return null;
  const top = w.reduce((a, s) => ((s.ciezar_kg ?? 0) > (a.ciezar_kg ?? 0) ? s : a), w[0]);
  if (typ === "czas") return `${w.length} × ${formatSeconds(top.czas_s)}`;
  if (typ === "powtorzenia") return `${w.length} × ${top.powtorzenia}`;
  return `${w.length} × ${top.powtorzenia} · ${formatLoad(top.ciezar_kg, tryb)}`;
}

export function prevForSet(last: Last, ex: Ex, set: SetRow) {
  if (!last) return null;
  const sameType = last.serie.filter((s) => s.typ === set.typ);
  const idx = ex.serie.filter((s) => s.typ === set.typ).findIndex((s) => s.id === set.id);
  const p = sameType[idx];
  if (!p) return null;
  const typ = ex.migawka.typ_pomiaru;
  const kg =
    p.ciezar_kg === null
      ? ""
      : formatNumber(ex.migawka.tryb_obciazenia === "para" ? p.ciezar_kg / 2 : p.ciezar_kg);
  if (typ === "czas") return formatSeconds(p.czas_s);
  if (typ === "powtorzenia") return `${p.powtorzenia ?? "—"}`;
  return `${kg} × ${p.powtorzenia ?? "—"}`;
}

export function doneError(ex: Ex, s: SetRow): string | null {
  const typ = ex.migawka.typ_pomiaru;
  if (typ === "czas") return s.czas_s && s.czas_s > 0 ? null : "Podaj czas serii";
  if (!s.powtorzenia || s.powtorzenia <= 0) return "Podaj liczbę powtórzeń";
  if (typ === "ciezar_powtorzenia" && s.ciezar_kg === null) return "Podaj ciężar";
  return null;
}

export function exProgress(ex: Ex) {
  const working = ex.serie.filter((s) => s.typ === "robocza");
  return {
    done: working.filter((s) => s.wykonano).length,
    total: working.length,
    all: ex.serie.length > 0 && ex.serie.every((s) => s.wykonano),
  };
}

/** Etykieta numeru serii: „R” dla rozgrzewki, w pozostałych numer kolejnej serii roboczej. */
export function setLabel(ex: Ex, index: number): string {
  if (ex.serie[index].typ === "rozgrzewkowa") return "R";
  return String(ex.serie.slice(0, index + 1).filter((s) => s.typ === "robocza").length);
}
