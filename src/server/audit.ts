import type { Prisma } from "@prisma/client";
import type { Tx } from "./db";

const SECRET_KEYS = /haslo|password|token|hash|secret/i;

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[…]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEYS.test(k) ? "[ukryte]" : scrub(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 300) return value.slice(0, 300) + "…";
  return value;
}

/** Zapis do dziennika zdarzeń – wywoływany w tej samej transakcji co zmiana. Sekrety są usuwane. */
export async function audit(
  tx: Tx,
  e: {
    wykonawca_id: string | null;
    akcja: string;
    typ_obiektu: string;
    obiekt_id?: string | number | null;
    dane?: unknown;
  },
) {
  await tx.dziennikZdarzen.create({
    data: {
      wykonawca_id: e.wykonawca_id,
      akcja: e.akcja,
      typ_obiektu: e.typ_obiektu,
      obiekt_id: e.obiekt_id === undefined || e.obiekt_id === null ? null : String(e.obiekt_id),
      dane: (e.dane === undefined ? undefined : (scrub(e.dane) as Prisma.InputJsonValue)) ?? undefined,
    },
  });
}
