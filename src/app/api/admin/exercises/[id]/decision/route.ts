import { api, body, idParam } from "@/server/http";
import { decideProposal } from "@/server/exercises";
import { decisionSchema } from "@/lib/validation";

export const POST = api.admin(async ({ req, params, session }) =>
  decideProposal(session.user.id, idParam(params), await body(req, decisionSchema)),
);
