import { z } from "zod";
import { api, query } from "@/server/http";
import { auditLog } from "@/server/admin";

export const GET = api.admin(async ({ req }) =>
  auditLog(
    query(
      req,
      z.object({ strona: z.coerce.number().int().min(1).optional(), akcja: z.string().max(64).optional() }),
    ),
  ),
);
