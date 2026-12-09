import { api, body } from "@/server/http";
import { addExerciseToPlan } from "@/server/plans";
import { addToPlanSchema } from "@/lib/validation";

export const POST = api.user(async ({ req, session }) =>
  addExerciseToPlan(session.user.id, await body(req, addToPlanSchema)),
);
