import { api, body } from "@/server/http";
import { loginSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { createSession, publicUser, verifyPassword } from "@/server/auth";
import { ApiError } from "@/server/errors";
import { clientIp, rateLimit } from "@/server/rate-limit";

export const POST = api.public(async ({ req }) => {
  const ip = clientIp(req);
  rateLimit(`login-ip:${ip}`, 30, 15 * 60_000);
  const d = await body(req, loginSchema);
  rateLimit(`login:${ip}:${d.email}`, 8, 15 * 60_000);
  const user = await prisma.uzytkownik.findUnique({ where: { email: d.email } });
  const ok = await verifyPassword(user?.haslo_hash ?? null, d.haslo);
  if (!user || !ok) throw new ApiError(401, "bledne_dane", "Nieprawidłowy e-mail lub hasło");
  if (user.status === "niepotwierdzone")
    throw new ApiError(
      403,
      "niepotwierdzone",
      "Potwierdź adres e-mail – sprawdź skrzynkę lub wyślij link ponownie.",
    );
  if (user.status === "zablokowane")
    throw new ApiError(403, "zablokowane", "Konto jest zablokowane. Skontaktuj się z administratorem.");
  await createSession(user.id, d.zapamietaj);
  const updated = await prisma.uzytkownik.update({
    where: { id: user.id },
    data: { ostatnie_logowanie: new Date() },
  });
  return { user: publicUser(updated) };
});
