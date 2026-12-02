import { api, body } from "@/server/http";
import { resetSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { consumeOneTimeToken, hashPassword, revokeAllSessions } from "@/server/auth";
import { ApiError } from "@/server/errors";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = api.public(async ({ req }) => {
  rateLimit(`reset:${clientIp(req)}`, 10, 15 * 60_000);
  const d = await body(req, resetSchema);
  const userId = await consumeOneTimeToken(d.token, "reset_hasla");
  if (!userId) throw new ApiError(400, "token_niewazny", "Link wygasł lub został już użyty. Poproś o nowy.");
  const hash = await hashPassword(d.haslo);
  await prisma.$transaction(async (tx) => {
    const u = await tx.uzytkownik.findUniqueOrThrow({ where: { id: userId } });
    if (u.status === "zablokowane") throw new ApiError(403, "zablokowane", "Konto jest zablokowane.");
    await tx.uzytkownik.update({
      where: { id: userId },
      data: {
        haslo_hash: hash,
        // kliknięcie linku z e-maila potwierdza też adres
        ...(u.status === "niepotwierdzone" ? { status: "aktywne", email_zweryfikowano: new Date() } : {}),
      },
    });
    await audit(tx, {
      wykonawca_id: userId,
      akcja: "reset_hasla",
      typ_obiektu: "uzytkownik",
      obiekt_id: userId,
    });
  });
  await revokeAllSessions(userId);
  return { ok: true, message: "Hasło zostało zmienione. Zaloguj się nowym hasłem." };
});
