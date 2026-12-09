import { api } from "@/server/http";
import { exerciseUserStats, getExerciseForUser } from "@/server/exercises";
import { notFound } from "@/server/errors";

export const GET = api.user(async ({ params, session }) => {
  const key = params.id;
  if (!key || key.length > 100) throw notFound();
  const c = await getExerciseForUser(session.user.id, session.user.rola === "admin", key);
  return { cwiczenie: c, statystyki: await exerciseUserStats(session.user.id, c.id) };
});
