import { z } from "zod";
import { api, body, idParam } from "@/server/http";
import { copyPlan } from "@/server/plans";

export const POST = api.user(async ({ req, params, session }) => {
  const d = await body(req, z.object({ nazwa: z.string().trim().min(2).max(80).optional() }));
  return { plan: await copyPlan(session.user.id, idParam(params), d.nazwa) };
});
