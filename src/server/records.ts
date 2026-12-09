import type { Tx } from "./db";
import { num } from "./http";

/** Najlepsza podstawa do obliczeń procentowych: prawdziwy 1RM (jeśli jest), w przeciwnym razie e1RM. */
export async function oneRmBasis(tx: Tx, userId: string, exerciseIds: string[]) {
  const recs = await tx.rekord.groupBy({
    by: ["cwiczenie_id", "typ"],
    where: { uzytkownik_id: userId, cwiczenie_id: { in: exerciseIds }, typ: { in: ["jeden_rm", "e1rm"] } },
    _max: { wartosc: true },
  });
  const out = new Map<string, { wartosc: number; zrodlo: "1rm" | "e1rm" }>();
  for (const id of exerciseIds) {
    const one = recs.find((r) => r.cwiczenie_id === id && r.typ === "jeden_rm")?._max.wartosc;
    const e = recs.find((r) => r.cwiczenie_id === id && r.typ === "e1rm")?._max.wartosc;
    if (one) out.set(id, { wartosc: num(one)!, zrodlo: "1rm" });
    else if (e) out.set(id, { wartosc: num(e)!, zrodlo: "e1rm" });
  }
  return out;
}
