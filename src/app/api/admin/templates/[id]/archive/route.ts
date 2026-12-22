import { z } from "zod";
import { api, body, idParam } from "@/server/http";
import { setPlanArchived } from "@/server/plans";

export const POST = api.admin(async ({ req, params, session }) => {
  const d = await body(req, z.object({ zarchiwizowany: z.boolean() }));
  return setPlanArchived(session.user.id, idParam(params), d.zarchiwizowany, { adminTemplate: true });
});
