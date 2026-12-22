import { api, idParam } from "@/server/http";
import { adminForceReset } from "@/server/admin";

export const POST = api.admin(async ({ params, session }) =>
  adminForceReset(session.user.id, idParam(params)),
);
