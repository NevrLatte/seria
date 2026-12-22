import { z } from "zod";
import { api, body, query } from "@/server/http";
import { listCatalog, proposeExercise } from "@/server/exercises";
import { exerciseProposalSchema, poziom } from "@/lib/validation";
import { rateLimit } from "@/server/rate-limit";

const q = z.object({
  q: z.string().max(80).optional(),
  grupa: z.coerce.number().int().positive().optional(),
  sprzet: z.coerce.number().int().positive().optional(),
  poziom: poziom.optional(),
});

export const GET = api.user(async ({ req }) => listCatalog(query(req, q)));

export const POST = api.user(async ({ req, session }) => {
  rateLimit(`propose:${session.user.id}`, 10, 60 * 60_000);
  const d = await body(req, exerciseProposalSchema);
  return { cwiczenie: await proposeExercise(session.user.id, d) };
});
