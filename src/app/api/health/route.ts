import { api } from "@/server/http";
import { prisma } from "@/server/db";

/** Kontrola żywotności (Docker HEALTHCHECK, monitoring): aplikacja + połączenie z bazą. Bez danych użytkowników. */
export const dynamic = "force-dynamic";
export const GET = api.public(async () => {
  await prisma.$queryRaw`SELECT 1`;
  return { ok: true };
});
