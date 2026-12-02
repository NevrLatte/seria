import { api, body } from "@/server/http";
import { forgotSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { createOneTimeToken } from "@/server/auth";
import { sendResetMail } from "@/server/mail";
import { clientIp, rateLimit } from "@/server/rate-limit";

export const POST = api.public(async ({ req }) => {
  rateLimit(`forgot:${clientIp(req)}`, 5, 15 * 60_000);
  const { email } = await body(req, forgotSchema);
  rateLimit(`forgot-email:${email}`, 3, 15 * 60_000);
  const u = await prisma.uzytkownik.findUnique({ where: { email } });
  if (u && u.status !== "zablokowane") {
    const token = await createOneTimeToken(u.id, "reset_hasla", 60 * 60_000);
    await sendResetMail(u.email, token);
  }
  return { ok: true, message: "Jeśli konto istnieje, wysłaliśmy link do ustawienia nowego hasła." };
});
