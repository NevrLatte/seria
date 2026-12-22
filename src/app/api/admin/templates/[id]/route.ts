import { api, body, idParam } from "@/server/http";
import { getPlanForRead, updatePlan } from "@/server/plans";
import { planSchema } from "@/lib/validation";
import { notFound } from "@/server/errors";

export const GET = api.admin(async ({ params, session }) => {
  const p = await getPlanForRead(session.user.id, true, idParam(params));
  if (!p.szablon) throw notFound("Nie znaleziono szablonu");
  return { plan: p };
});
export const PUT = api.admin(async ({ req, params, session }) => ({
  plan: await updatePlan(session.user.id, idParam(params), await body(req, planSchema), {
    adminTemplate: true,
  }),
}));
