import { z } from "zod";
import { api, query } from "@/server/http";
import { historyCalendar } from "@/server/stats";

export const GET = api.user(async ({ req, session }) => {
  const { miesiac } = query(req, z.object({ miesiac: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }));
  return historyCalendar(session.user.id, session.user.strefa_czasowa, miesiac);
});
