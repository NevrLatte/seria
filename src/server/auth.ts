import { createHash, randomBytes } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { cookies } from "next/headers";
import type { TypTokenu, Uzytkownik } from "@prisma/client";
import { prisma } from "./db";
import { env } from "./env";
import { ApiError, forbidden, unauthorized } from "./errors";

export const SESSION_COOKIE = "seria_sesja";
const SESSION_SHORT_MS = 12 * 60 * 60 * 1000; // 12 h bez „Zapamiętaj mnie”
const SESSION_LONG_MS = 30 * 24 * 60 * 60 * 1000; // 30 dni z „Zapamiętaj mnie”
const ROTATE_AFTER_MS = 24 * 60 * 60 * 1000; // rotacja tokenu sesji co dobę
const TOUCH_AFTER_MS = 5 * 60 * 1000;

// Argon2id – parametry zgodne z rekomendacją OWASP (m=19 MiB, t=2, p=1)
const ARGON_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 as const };
let dummyHash: string | null = null;

export async function hashPassword(pw: string): Promise<string> {
  return argonHash(pw, ARGON_OPTS);
}

export async function verifyPassword(hash: string | null, pw: string): Promise<boolean> {
  if (!hash) {
    // wyrównanie czasu odpowiedzi, gdy konto nie istnieje
    dummyHash ??= await argonHash("seria-dummy-password", ARGON_OPTS);
    await argonVerify(dummyHash, pw).catch(() => false);
    return false;
  }
  try {
    return await argonVerify(hash, pw);
  } catch {
    return false;
  }
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Tworzy jednorazowy token (reset/weryfikacja). Zwraca jawny token – trafia wyłącznie do e-maila. */
export async function createOneTimeToken(
  userId: string,
  typ: Exclude<TypTokenu, "odswiezanie">,
  ttlMs: number,
) {
  const token = newToken();
  await prisma.$transaction([
    // poprzednie niewykorzystane tokeny tego typu przestają działać
    prisma.tokenAutoryzacji.updateMany({
      where: { uzytkownik_id: userId, typ, uzyto: null },
      data: { uzyto: new Date() },
    }),
    prisma.tokenAutoryzacji.create({
      data: { uzytkownik_id: userId, typ, token_hash: sha256(token), wygasa: new Date(Date.now() + ttlMs) },
    }),
  ]);
  return token;
}

/** Zużywa token jednorazowy atomowo. Zwraca id użytkownika lub null. */
export async function consumeOneTimeToken(
  token: string,
  typ: Exclude<TypTokenu, "odswiezanie">,
): Promise<string | null> {
  const h = sha256(token);
  const now = new Date();
  const rec = await prisma.tokenAutoryzacji.findUnique({ where: { token_hash: h } });
  if (!rec || rec.typ !== typ || rec.uzyto || rec.wygasa <= now) return null;
  const upd = await prisma.tokenAutoryzacji.updateMany({
    where: { id: rec.id, uzyto: null },
    data: { uzyto: now },
  });
  return upd.count === 1 ? rec.uzytkownik_id : null;
}

async function setSessionCookie(token: string, remember: boolean) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.appUrl.startsWith("https://"),
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: SESSION_LONG_MS / 1000 } : {}),
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function createSession(userId: string, remember: boolean) {
  const token = newToken();
  const ttl = remember ? SESSION_LONG_MS : SESSION_SHORT_MS;
  await prisma.tokenAutoryzacji.create({
    data: {
      uzytkownik_id: userId,
      typ: "odswiezanie",
      token_hash: sha256(token),
      wygasa: new Date(Date.now() + ttl),
      zapamietaj: remember,
      ostatnio_uzyto: new Date(),
    },
  });
  await setSessionCookie(token, remember);
}

export async function revokeAllSessions(userId: string, tx = prisma) {
  await tx.tokenAutoryzacji.updateMany({
    where: { uzytkownik_id: userId, typ: "odswiezanie", uzyto: null },
    data: { uzyto: new Date() },
  });
}

export interface SessionCtx {
  user: Uzytkownik;
  sessionId: string;
}

/**
 * Odczytuje sesję z ciasteczka. Przy każdej chronionej operacji sprawdza status konta.
 * Wykonuje przesuwanie terminu (sesja krótka) i rotację tokenu (co dobę).
 */
export async function getSession(): Promise<SessionCtx | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rec = await prisma.tokenAutoryzacji.findUnique({
    where: { token_hash: sha256(token) },
    include: { uzytkownik: true },
  });
  const now = Date.now();
  if (!rec || rec.typ !== "odswiezanie" || rec.uzyto || rec.wygasa.getTime() <= now) return null;
  if (rec.uzytkownik.status !== "aktywne") {
    await revokeAllSessions(rec.uzytkownik_id);
    return null;
  }
  const lastUsed = rec.ostatnio_uzyto?.getTime() ?? 0;
  if (now - rec.utworzono.getTime() > ROTATE_AFTER_MS) {
    // rotacja: nowy token, stary unieważniony
    const fresh = newToken();
    const ttl = rec.zapamietaj ? SESSION_LONG_MS : SESSION_SHORT_MS;
    const created = await prisma.$transaction(async (tx) => {
      const upd = await tx.tokenAutoryzacji.updateMany({
        where: { id: rec.id, uzyto: null },
        data: { uzyto: new Date() },
      });
      if (upd.count !== 1) return null;
      return tx.tokenAutoryzacji.create({
        data: {
          uzytkownik_id: rec.uzytkownik_id,
          typ: "odswiezanie",
          token_hash: sha256(fresh),
          wygasa: new Date(now + ttl),
          zapamietaj: rec.zapamietaj,
          ostatnio_uzyto: new Date(),
        },
      });
    });
    if (!created) return null;
    try {
      await setSessionCookie(fresh, rec.zapamietaj);
    } catch {
      // komponent serwerowy nie może ustawić ciasteczka – rotacja nastąpi przy najbliższym wywołaniu API
    }
    return { user: rec.uzytkownik, sessionId: created.id };
  }
  if (now - lastUsed > TOUCH_AFTER_MS) {
    await prisma.tokenAutoryzacji.update({
      where: { id: rec.id },
      data: {
        ostatnio_uzyto: new Date(),
        ...(rec.zapamietaj ? {} : { wygasa: new Date(now + SESSION_SHORT_MS) }),
      },
    });
  }
  return { user: rec.uzytkownik, sessionId: rec.id };
}

export async function requireUser(): Promise<SessionCtx> {
  const s = await getSession();
  if (!s) throw unauthorized();
  return s;
}

export async function requireAdmin(): Promise<SessionCtx> {
  const s = await requireUser();
  if (s.user.rola !== "admin") throw forbidden("Ta operacja wymaga roli administratora");
  return s;
}

export async function endSession(sessionId: string) {
  await prisma.tokenAutoryzacji.updateMany({
    where: { id: sessionId, uzyto: null },
    data: { uzyto: new Date() },
  });
  await clearSessionCookie();
}

export function publicUser(u: Uzytkownik) {
  return {
    id: u.id,
    email: u.email,
    nazwa_wyswietlana: u.nazwa_wyswietlana,
    rola: u.rola,
    status: u.status,
    cel_tygodniowy: u.cel_tygodniowy,
    strefa_czasowa: u.strefa_czasowa,
    przerwa_domyslna_s: u.przerwa_domyslna_s,
    utworzono: u.utworzono.toISOString(),
  };
}
export type PublicUser = ReturnType<typeof publicUser>;

export function assertPasswordPolicy(pw: string) {
  if (pw.length < 8 || pw.length > 128)
    throw new ApiError(400, "niepoprawne_dane", "Hasło musi mieć 8–128 znaków");
}
