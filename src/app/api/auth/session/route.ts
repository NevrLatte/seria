import { api } from "@/server/http";
import { publicUser } from "@/server/auth";

export const GET = api.user(async ({ session }) => ({ user: publicUser(session.user) }));
