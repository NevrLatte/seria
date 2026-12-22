import { z } from "zod";
import { api, body, idParam } from "@/server/http";
import { adminSetExerciseStatus } from "@/server/exercises";

export const POST = api.admin(async ({ req, params, session }) => {
  const d = await body(req, z.object({ status: z.enum(["opublikowane", "ukryte"]) }));
  return { cwiczenie: await adminSetExerciseStatus(session.user.id, idParam(params), d.status) };
});
