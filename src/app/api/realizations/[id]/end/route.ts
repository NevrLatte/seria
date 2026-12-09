import { api, idParam } from "@/server/http";
import { endRealization } from "@/server/plans";

export const POST = api.user(async ({ params, session }) =>
  endRealization(session.user.id, idParam(params), session.user.strefa_czasowa),
);
