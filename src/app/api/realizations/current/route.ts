import { api } from "@/server/http";
import { prisma } from "@/server/db";
import { realizationOverview } from "@/server/realization";

export const GET = api.user(async ({ session }) => ({
  realizacja: await realizationOverview(prisma, session.user.id),
}));
