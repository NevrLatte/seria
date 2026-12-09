import { api, idParam } from "@/server/http";
import { workoutSummary } from "@/server/workouts";

export const GET = api.user(async ({ params, session }) => ({
  podsumowanie: await workoutSummary(session.user.id, idParam(params)),
}));
