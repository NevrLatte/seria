import { z } from "zod";
import { api, query } from "@/server/http";
import { progress } from "@/server/stats";

export const GET = api.user(async ({ req, session }) => {
  const q = query(
    req,
    z.object({ zakres: z.enum(["4t", "12t", "6m", "1r"]).default("12t"), cwiczenie: z.uuid().optional() }),
  );
  return progress(session.user.id, session.user.strefa_czasowa, q.zakres, q.cwiczenie);
});
