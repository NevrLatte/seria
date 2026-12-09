import { api, idParam } from "@/server/http";
import { getPlanForRead } from "@/server/plans";
import { notFound } from "@/server/errors";

export const GET = api.user(async ({ params, session }) => {
  const p = await getPlanForRead(session.user.id, false, idParam(params));
  if (!p.szablon) throw notFound("Nie znaleziono planu");
  return { plan: p };
});
