import { api, body, idParam } from "@/server/http";
import { adminUpdateExercise } from "@/server/exercises";
import { exerciseAdminSchema } from "@/lib/validation";

export const PUT = api.admin(async ({ req, params, session }) => ({
  cwiczenie: await adminUpdateExercise(
    session.user.id,
    idParam(params),
    await body(req, exerciseAdminSchema),
  ),
}));
