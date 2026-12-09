import { z } from "zod";
import { api, body } from "@/server/http";
import { processMutations } from "@/server/workouts";
import { syncRequestSchema } from "@/lib/validation";
import { rateLimit } from "@/server/rate-limit";

/**
 * Protokół synchronizacji v1: klient wysyła uporządkowaną listę mutacji (max 50).
 * Każda mutacja ma client_mutation_id – serwer deduplikuje je trwale (tabela mutacje_klienta).
 * Odpowiedź: wynik każdej mutacji (zastosowano | duplikat | konflikt | odrzucono).
 */
export const POST = api.user(async ({ req, session }) => {
  rateLimit(`sync:${session.user.id}`, 240, 60_000);
  const device = z
    .string()
    .regex(/^[a-zA-Z0-9-]{8,64}$/)
    .catch("nieznane")
    .parse(req.headers.get("x-seria-urzadzenie") ?? "");
  const d = await body(req, syncRequestSchema);
  const wyniki = await processMutations(
    { userId: session.user.id, device, tz: session.user.strefa_czasowa },
    d.mutacje,
  );
  return { wersja_protokolu: 1, wyniki };
});
