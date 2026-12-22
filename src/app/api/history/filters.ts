import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const historyQuery = z.object({
  plan: z.union([z.uuid(), z.literal("dowolne")]).optional(),
  od: day.optional(),
  do: day.optional(),
  dzien: day.optional(),
  status: z.enum(["ukonczony", "przerwany", "wszystkie"]).optional(),
  strona: z.coerce.number().int().min(1).max(10000).optional(),
});
