import { z } from "zod";
import { api, body } from "@/server/http";
import { rejectProgression } from "@/server/workouts";
import { uuid } from "@/lib/validation";

export const POST = api.user(async ({ req, session }) => {
  const d = await body(req, z.object({ trening_id: uuid, cwiczenie_planu_id: uuid }));
  return rejectProgression(session.user.id, d.trening_id, d.cwiczenie_planu_id);
});
