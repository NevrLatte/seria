import { api, body } from "@/server/http";
import { adminTemplates } from "@/server/admin";
import { createPlan } from "@/server/plans";
import { planSchema } from "@/lib/validation";

export const GET = api.admin(async () => ({ items: await adminTemplates() }));
export const POST = api.admin(async ({ req, session }) => ({
  plan: await createPlan(session.user.id, await body(req, planSchema), { szablon: true }),
}));
