import { api, body } from "@/server/http";
import { tokenSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { consumeOneTimeToken } from "@/server/auth";
import { ApiError } from "@/server/errors";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = api.public(async ({ req }) => {
  rateLimit(`verify:${clientIp(req)}`, 20, 15 * 60_000);
  const { token } = await body(req, tokenSchema);
  const userId = await consumeOneTimeToken(token, "weryfikacja");
  if (!userId)
    throw new ApiError(400, "token_niewazny", "Link wygasł lub został już użyty. Wyślij nowy link.");
  await prisma.$transaction(async (tx) => {
    const u = await tx.uzytkownik.findUniqueOrThrow({ where: { id: userId } });
    if (u.status === "niepotwierdzone") {
      await tx.uzytkownik.update({
        where: { id: userId },
        data: { status: "aktywne", email_zweryfikowano: new Date() },
      });
      await audit(tx, {
        wykonawca_id: userId,
        akcja: "weryfikacja_email",
        typ_obiektu: "uzytkownik",
        obiekt_id: userId,
      });
    }
  });
  return { ok: true, message: "Adres e-mail potwierdzony. Możesz się zalogować." };
});
