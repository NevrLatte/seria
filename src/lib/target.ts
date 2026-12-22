/** Opis celu ćwiczenia: „5 × 5 · 125 kg”, „3 × 10 · 2 × 20 kg”, „3 × 45 s”, „3 × 8–12”. */
import { formatLoad, formatSeconds } from "./format";
import type { ResolvedTarget } from "./metrics";

const T = " × ";

export function targetText(
  cel: Pick<
    ResolvedTarget,
    "serie" | "powtorzenia" | "czas_s" | "ciezar_kg" | "procent_1rm" | "wymaga_referencji"
  >,
  typ: string,
  tryb: string,
): string {
  const parts: string[] = [];
  if (typ === "czas") parts.push(`${cel.serie}${T}${formatSeconds(cel.czas_s)}`);
  else parts.push(`${cel.serie}${T}${cel.powtorzenia ?? "—"}`);
  if (typ === "ciezar_powtorzenia") {
    if (cel.ciezar_kg !== null) parts.push(formatLoad(cel.ciezar_kg, tryb));
    else if (cel.procent_1rm !== null) parts.push(`${String(cel.procent_1rm).replace(".", ",")}% 1RM`);
  } else if (tryb === "masa_ciala" && cel.ciezar_kg) parts.push(formatLoad(cel.ciezar_kg, tryb));
  return parts.join(" · ");
}

type DoneSet = {
  typ: string;
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  wykonano: string | null;
};

/**
 * Skrót wykonanych serii roboczych: „4 × 5 · 92,5 kg”, a gdy serie się różnią – „5, 5, 4 · 90–92,5 kg”.
 * Serie rozgrzewkowe pomijamy (chyba że nie ma roboczych).
 */
export function doneSetsText(serie: DoneSet[], typ: string, tryb: string): string {
  const done = serie.filter((s) => s.wykonano);
  const work = done.filter((s) => s.typ === "robocza");
  const list = work.length ? work : done;
  if (!list.length) return "brak wykonanych serii";
  const amount = (s: DoneSet) => (typ === "czas" ? formatSeconds(s.czas_s) : String(s.powtorzenia ?? "—"));
  const amounts = list.map(amount);
  const loads = [...new Set(list.map((s) => s.ciezar_kg))];
  const sameAmount = amounts.every((a) => a === amounts[0]);
  const head = sameAmount ? `${list.length}${T}${amounts[0]}` : amounts.join(", ");
  const showLoad = typ === "ciezar_powtorzenia" || (tryb === "masa_ciala" && loads.some((l) => l));
  if (!showLoad) return head;
  if (loads.length === 1) return `${head} · ${formatLoad(loads[0], tryb)}`;
  const nums = loads.filter((l): l is number => l !== null).sort((a, b) => a - b);
  if (!nums.length) return head;
  return `${head} · ${formatLoad(nums[0], tryb)} – ${formatLoad(nums[nums.length - 1], tryb)}`;
}
