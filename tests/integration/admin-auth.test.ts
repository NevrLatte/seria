import { describe, expect, it } from "vitest";
import { adminForceReset, adminUpdateUser } from "@/server/admin";
import { audit } from "@/server/audit";
import { consumeOneTimeToken, createOneTimeToken, hashPassword, sha256, verifyPassword } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { makeUser, prisma } from "./helpers";

describe("Uwierzytelnianie", () => {
  it("hasła: Argon2id, weryfikacja i brak jawnego hasła w bazie", async () => {
    const h = await hashPassword("Bezpieczne1!haslo");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "Bezpieczne1!haslo")).toBe(true);
    expect(await verifyPassword(h, "zle-haslo")).toBe(false);
    expect(await verifyPassword(null, "cokolwiek")).toBe(false);
  });

  it("token jednorazowy: w bazie tylko skrót, działa raz, nowszy unieważnia starszy", async () => {
    const u = await makeUser("token");
    const t1 = await createOneTimeToken(u.id, "reset_hasla", 60_000);
    const t2 = await createOneTimeToken(u.id, "reset_hasla", 60_000);
    expect(await prisma.tokenAutoryzacji.count({ where: { token_hash: t2 } })).toBe(0);
    expect(await prisma.tokenAutoryzacji.count({ where: { token_hash: sha256(t2) } })).toBe(1);
    expect(await consumeOneTimeToken(t1, "reset_hasla")).toBeNull();
    expect(await consumeOneTimeToken(t2, "weryfikacja")).toBeNull();
    expect(await consumeOneTimeToken(t2, "reset_hasla")).toBe(u.id);
    expect(await consumeOneTimeToken(t2, "reset_hasla")).toBeNull();
  });

  it("wygasły token jest odrzucany", async () => {
    const u = await makeUser("wygasly");
    const t = await createOneTimeToken(u.id, "reset_hasla", 60_000);
    const past = new Date(Date.now() - 3600_000);
    await prisma.tokenAutoryzacji.update({
      where: { token_hash: sha256(t) },
      data: { utworzono: new Date(past.getTime() - 60_000), wygasa: past },
    });
    expect(await consumeOneTimeToken(t, "reset_hasla")).toBeNull();
  });

  it("limiter zapytań zwraca 429 po przekroczeniu limitu", () => {
    const key = `test:${crypto.randomUUID()}`;
    for (let i = 0; i < 3; i++) rateLimit(key, 3, 60_000);
    expect(() => rateLimit(key, 3, 60_000)).toThrowError(expect.objectContaining({ status: 429 }));
  });
});

describe("Administracja", () => {
  it("nie można odebrać uprawnień ostatniemu aktywnemu administratorowi", async () => {
    const admins = await prisma.uzytkownik.findMany({ where: { rola: "admin", status: "aktywne" } });
    const extra = await makeUser("admin2", { rola: "admin" });
    // przy ≥ 2 adminach odebranie roli jest dozwolone
    await adminUpdateUser(admins[0].id, extra.id, { rola: "uzytkownik" });
    // zostawiamy dokładnie jednego aktywnego admina i próbujemy go zablokować
    const rest = await prisma.uzytkownik.findMany({ where: { rola: "admin", status: "aktywne" } });
    for (const a of rest.slice(1))
      await prisma.uzytkownik.update({ where: { id: a.id }, data: { rola: "uzytkownik" } });
    const last = rest[0];
    await expect(adminUpdateUser(last.id, last.id, { status: "zablokowane" })).rejects.toMatchObject({
      status: 409,
      code: "ostatni_admin",
    });
    await expect(adminUpdateUser(last.id, last.id, { rola: "uzytkownik" })).rejects.toMatchObject({
      status: 409,
      code: "ostatni_admin",
    });
    for (const a of rest.slice(1))
      await prisma.uzytkownik.update({ where: { id: a.id }, data: { rola: "admin" } });
  });

  it("blokada konta unieważnia sesje i trafia do dziennika zdarzeń", async () => {
    const [admin] = await prisma.uzytkownik.findMany({ where: { rola: "admin", status: "aktywne" } });
    const u = await makeUser("blokada");
    await prisma.tokenAutoryzacji.create({
      data: {
        uzytkownik_id: u.id,
        typ: "odswiezanie",
        token_hash: sha256(crypto.randomUUID()),
        wygasa: new Date(Date.now() + 3600_000),
      },
    });
    await adminUpdateUser(admin.id, u.id, { status: "zablokowane" });
    expect(
      await prisma.tokenAutoryzacji.count({
        where: { uzytkownik_id: u.id, typ: "odswiezanie", uzyto: null },
      }),
    ).toBe(0);
    const log = await prisma.dziennikZdarzen.findFirstOrThrow({
      where: { obiekt_id: u.id, akcja: "blokada_konta" },
    });
    expect(log.wykonawca_id).toBe(admin.id);
  });

  it("wymuszenie resetu hasła zmienia hash i nie zapisuje go w dzienniku", async () => {
    const [admin] = await prisma.uzytkownik.findMany({ where: { rola: "admin", status: "aktywne" } });
    const u = await makeUser("reset");
    await adminForceReset(admin.id, u.id);
    const after = await prisma.uzytkownik.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.haslo_hash).not.toBe("nieuzywany-w-testach");
    const log = await prisma.dziennikZdarzen.findFirstOrThrow({
      where: { obiekt_id: u.id, akcja: "wymuszenie_resetu_hasla" },
    });
    expect(JSON.stringify(log.dane ?? {})).not.toContain("$argon2");
  });

  it("dziennik zdarzeń maskuje pola z sekretami", async () => {
    const u = await makeUser("audyt");
    await prisma.$transaction((tx) =>
      audit(tx, {
        wykonawca_id: u.id,
        akcja: "test",
        typ_obiektu: "test",
        dane: { haslo: "tajne", token: "abc", zagniezdzone: { haslo_hash: "x" }, ok: 1 },
      }),
    );
    const log = await prisma.dziennikZdarzen.findFirstOrThrow({
      where: { wykonawca_id: u.id, akcja: "test" },
    });
    const s = JSON.stringify(log.dane);
    expect(s).not.toContain("tajne");
    expect(s).not.toContain("abc");
    expect(s).toContain('"ok":1');
  });
});
