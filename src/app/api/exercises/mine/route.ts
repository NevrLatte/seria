import { api } from "@/server/http";
import { myProposals } from "@/server/exercises";

export const GET = api.user(async ({ session }) => ({ items: await myProposals(session.user.id) }));
