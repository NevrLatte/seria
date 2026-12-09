import { api } from "@/server/http";
import { offlinePackage } from "@/server/stats";
import { publicUser } from "@/server/auth";

export const GET = api.user(async ({ session }) => ({
  user: publicUser(session.user),
  pakiet: await offlinePackage(session.user.id),
}));
