import { z } from "zod";
import { api, body, idParam } from "@/server/http";
import { activatePlan } from "@/server/plans";

export const POST = api.user(async ({ req, params, session }) => {
  const d = await body(req, z.object({ zastap: z.boolean().default(false) }));
  return activatePlan(session.user.id, idParam(params), {
    zastap: d.zastap,
    tz: session.user.strefa_czasowa,
  });
});
