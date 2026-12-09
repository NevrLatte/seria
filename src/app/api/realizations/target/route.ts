import { z } from "zod";
import { api, body } from "@/server/http";
import { setRealizationTarget } from "@/server/workouts";
import { uuid } from "@/lib/validation";

export const PUT = api.user(async ({ req, session }) => {
  const d = await body(
    req,
    z.object({ realizacja_id: uuid, cwiczenie_planu_id: uuid, ciezar_kg: z.number().min(0).max(1000) }),
  );
  return setRealizationTarget(session.user.id, d.realizacja_id, d.cwiczenie_planu_id, d.ciezar_kg);
});
