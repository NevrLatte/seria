import { api } from "@/server/http";
import { adminStats } from "@/server/admin";

export const GET = api.admin(async ({ session }) => adminStats(session.user.strefa_czasowa));
