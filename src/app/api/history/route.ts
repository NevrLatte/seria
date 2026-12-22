import { api, query } from "@/server/http";
import { historyList } from "@/server/stats";
import { historyQuery } from "./filters";

export const GET = api.user(async ({ req, session }) =>
  historyList(session.user.id, session.user.strefa_czasowa, query(req, historyQuery)),
);
