import { z } from "zod";
import { api, body } from "@/server/http";
import { profileSchema } from "@/lib/validation";
import { prisma } from "@/server/db";
import { clearSessionCookie, publicUser, verifyPassword } from "@/server/auth";
import { ApiError, conflict } from "@/server/errors";
import { audit } from "@/server/audit";

export const GET = api.user(async ({ session }) => ({ user: publicUser(session.user) }));

export const PATCH = api.user(async ({ req, session }) => {
  const d = await body(req, profileSchema);
  const u = await prisma.uzytkownik.update({ where: { id: session.user.id }, data: d });
  return { user: publicUser(u) };
});

/** Usunięcie konta wraz z danymi (po potwierdzeniu hasłem). */
export const DELETE = api.user(async ({ req, session }) => {
  const d = await body(
    req,
    z.object({ haslo: z.string().min(1, "Podaj hasło"), potwierdzenie: z.literal("USUŃ") }),
  );
  if (!(await verifyPassword(session.user.haslo_hash, d.haslo)))
    throw new ApiError(400, "bledne_haslo", "Nieprawidłowe hasło", { haslo: "Nieprawidłowe hasło" });
  if (session.user.rola === "admin") {
    const admins = await prisma.uzytkownik.count({ where: { rola: "admin", status: "aktywne" } });
    if (admins <= 1) throw conflict("ostatni_admin", "Nie można usunąć ostatniego aktywnego administratora");
  }
  await prisma.$transaction(async (tx) => {
    await audit(tx, {
      wykonawca_id: null,
      akcja: "usuniecie_konta",
      typ_obiektu: "uzytkownik",
      obiekt_id: session.user.id,
    });
    await tx.uzytkownik.delete({ where: { id: session.user.id } });
  });
  await clearSessionCookie();
  return { ok: true };
});
