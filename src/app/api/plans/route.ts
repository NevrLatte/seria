import { z } from "zod";
import { api, body } from "@/server/http";
import { createPlan, listMyPlans } from "@/server/plans";
import { planSchema, uuid } from "@/lib/validation";
import { rateLimit } from "@/server/rate-limit";

export const GET = api.user(async ({ session }) => ({ items: await listMyPlans(session.user.id) }));

export const POST = api.user(async ({ req, session }) => {
  rateLimit(`plan-create:${session.user.id}`, 60, 60 * 60_000);
  const raw = await body(req, z.object({ zrodlo_id: uuid.nullable().optional(), plan: z.unknown() }));
  const plan = planSchema.parse(raw.plan);
  return { plan: await createPlan(session.user.id, plan, { zrodloId: raw.zrodlo_id ?? null }) };
});
