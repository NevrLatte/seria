import { api } from "@/server/http";
import { dashboard } from "@/server/stats";

export const GET = api.user(async ({ session }) =>
  dashboard(session.user.id),
);
