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
