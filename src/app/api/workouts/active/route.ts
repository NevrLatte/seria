import { api } from "@/server/http";
import { getActiveWorkout } from "@/server/workouts";

export const GET = api.user(async ({ session }) => ({ trening: await getActiveWorkout(session.user.id) }));
