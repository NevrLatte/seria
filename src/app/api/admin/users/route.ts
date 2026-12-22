import { z } from "zod";
import { api, body, query } from "@/server/http";
import { adminCreateUser, listUsers } from "@/server/admin";
import { adminUserSchema } from "@/lib/validation";

export const GET = api.admin(async ({ req }) =>
  listUsers(
    query(
      req,
      z.object({
        q: z.string().max(100).optional(),
        rola: z.enum(["uzytkownik", "admin"]).optional(),
        status: z.enum(["aktywne", "zablokowane", "niepotwierdzone"]).optional(),
        strona: z.coerce.number().int().min(1).optional(),
      }),
    ),
  ),
);

export const POST = api.admin(async ({ req, session }) =>
  adminCreateUser(session.user.id, await body(req, adminUserSchema)),
);
