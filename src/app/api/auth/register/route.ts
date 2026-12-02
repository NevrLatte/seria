import { api, body } from "@/server/http";
import { registerSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { createOneTimeToken, hashPassword } from "@/server/auth";
import { sendAccountExistsMail, sendVerificationMail } from "@/server/mail";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = api.public(async ({ req }) => {
  rateLimit(`register:${clientIp(req)}`, 5, 15 * 60_000);
  const d = await body(req, registerSchema);
  const existing = await prisma.uzytkownik.findUnique({ where: { email: d.email } });
  if (existing) {
    // nie ujawniamy, że konto istnieje – informacja trafia wyłącznie na skrzynkę
    await sendAccountExistsMail(d.email);
  } else {
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.uzytkownik.create({
        data: {
          email: d.email,
          haslo_hash: await hashPassword(d.haslo),
          nazwa_wyswietlana: d.nazwa,
          rola: "uzytkownik", // rejestracja nigdy nie nadaje roli admina
          status: "niepotwierdzone",
        },
      });
      await audit(tx, {
        wykonawca_id: u.id,
        akcja: "rejestracja",
        typ_obiektu: "uzytkownik",
        obiekt_id: u.id,
      });
      return u;
    });
    const token = await createOneTimeToken(user.id, "weryfikacja", 24 * 3600_000);
    await sendVerificationMail(user.email, user.nazwa_wyswietlana, token);
  }
  return {
    ok: true,
    message: "Jeśli adres jest poprawny, wysłaliśmy na niego link aktywacyjny. Sprawdź skrzynkę.",
  };
});
