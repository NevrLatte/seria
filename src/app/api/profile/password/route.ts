import { api, body } from "@/server/http";
import { changePasswordSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { createSession, hashPassword, revokeAllSessions, verifyPassword } from "@/server/auth";
import { ApiError } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = api.user(async ({ req, session }) => {
  rateLimit(`pw:${session.user.id}`, 5, 15 * 60_000);
  const d = await body(req, changePasswordSchema);
  if (!(await verifyPassword(session.user.haslo_hash, d.obecne)))
    throw new ApiError(400, "bledne_haslo", "Obecne hasło jest nieprawidłowe", {
      obecne: "Nieprawidłowe hasło",
    });
  await prisma.$transaction(async (tx) => {
    await tx.uzytkownik.update({
      where: { id: session.user.id },
      data: { haslo_hash: await hashPassword(d.haslo) },
    });
    await audit(tx, {
      wykonawca_id: session.user.id,
      akcja: "zmiana_hasla",
      typ_obiektu: "uzytkownik",
      obiekt_id: session.user.id,
    });
  });
  // pozostałe sesje unieważnione, bieżące urządzenie dostaje nową
  await revokeAllSessions(session.user.id);
  await createSession(session.user.id, true);
  return { ok: true };
});
