import { api } from "@/server/http";
import { historyPlans } from "@/server/stats";

export const GET = api.user(async ({ session }) => ({ items: await historyPlans(session.user.id) }));
