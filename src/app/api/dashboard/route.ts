import { api } from "@/server/http";
import { dashboard } from "@/server/stats";

export const GET = api.user(async ({ session }) =>
  dashboard(session.user.id, session.user.strefa_czasowa, session.user.cel_tygodniowy),
);
