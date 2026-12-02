import { api, body } from "@/server/http";
import { forgotSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { createOneTimeToken } from "@/server/auth";
import { sendVerificationMail } from "@/server/mail";
import { clientIp, rateLimit } from "@/server/rate-limit";

export const POST = api.public(async ({ req }) => {
  rateLimit(`resend:${clientIp(req)}`, 5, 15 * 60_000);
  const { email } = await body(req, forgotSchema);
  const u = await prisma.uzytkownik.findUnique({ where: { email } });
  if (u && u.status === "niepotwierdzone") {
    const token = await createOneTimeToken(u.id, "weryfikacja", 24 * 3600_000);
    await sendVerificationMail(u.email, u.nazwa_wyswietlana, token);
  }
  return { ok: true, message: "Jeśli konto wymaga potwierdzenia, wysłaliśmy nowy link." };
});
