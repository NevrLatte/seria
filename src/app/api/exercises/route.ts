import { z } from "zod";
import { api, query } from "@/server/http";
import { listCatalog } from "@/server/exercises";
import { poziom } from "@/lib/validation";

const q = z.object({
  q: z.string().max(80).optional(),
  grupa: z.coerce.number().int().positive().optional(),
  sprzet: z.coerce.number().int().positive().optional(),
  poziom: poziom.optional(),
});

export const GET = api.user(async ({ req }) => listCatalog(query(req, q)));
