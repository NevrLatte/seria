import { api, idParam } from "@/server/http";
import { getWorkout } from "@/server/workouts";

export const GET = api.user(async ({ params, session }) => ({
  trening: await getWorkout(session.user.id, idParam(params)),
}));
