import { z } from "zod";
import { api, query } from "@/server/http";
import { listTemplates } from "@/server/plans";
import { celPlanu } from "@/lib/validation";

export const GET = api.user(async ({ req }) => {
  const { cel } = query(req, z.object({ cel: celPlanu.optional() }));
  return { items: await listTemplates(cel) };
});
