import { api, body, idParam } from "@/server/http";
import { adminUpdateUser } from "@/server/admin";
import { adminUserUpdateSchema } from "@/lib/validation";

export const PATCH = api.admin(async ({ req, params, session }) =>
  adminUpdateUser(session.user.id, idParam(params), await body(req, adminUserUpdateSchema)),
);
