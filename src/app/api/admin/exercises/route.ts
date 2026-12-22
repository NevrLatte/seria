import { z } from "zod";
import { api, body, query } from "@/server/http";
import { adminExercises } from "@/server/admin";
import { adminCreateExercise } from "@/server/exercises";
import { exerciseAdminSchema } from "@/lib/validation";

export const GET = api.admin(async ({ req }) => ({
  items: await adminExercises(
    query(
      req,
      z.object({
        q: z.string().max(80).optional(),
        status: z.enum(["szkic", "oczekuje", "opublikowane", "ukryte", "odrzucone"]).optional(),
        grupa: z.coerce.number().int().positive().optional(),
        sprzet: z.coerce.number().int().positive().optional(),
      }),
    ),
  ),
}));

export const POST = api.admin(async ({ req, session }) => ({
  cwiczenie: await adminCreateExercise(session.user.id, await body(req, exerciseAdminSchema)),
}));
