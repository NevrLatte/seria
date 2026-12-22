import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD, login, newUser } from "./helpers";

test.describe("Logowanie i dostęp", () => {
  test("niezalogowany trafia na logowanie z parametrem next", async ({ page }) => {
    await page.goto("/historia");
    await page.waitForURL(/\/logowanie\?next=%2Fhistoria/);
    await expect(page.getByRole("button", { name: "Zaloguj się" })).toBeVisible();
  });

  test("błędne hasło – ogólny komunikat bez ujawniania, czy konto istnieje", async ({ page }) => {
    await page.goto("/logowanie");
    await page.getByLabel("E-mail").fill("ola.nowak@przyklad.pl");
    await page.getByLabel("Hasło", { exact: true }).fill("zle-haslo-123");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText("Nieprawidłowy e-mail lub hasło")).toBeVisible();
    await page.getByLabel("E-mail").fill("nie-ma-takiego@przyklad.pl");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText("Nieprawidłowy e-mail lub hasło")).toBeVisible();
  });

  test("konto zablokowane i niepotwierdzone nie logują się", async ({ page }) => {
    await page.goto("/logowanie");
    await page.getByLabel("E-mail").fill("t.lewandowski@przyklad.pl");
    await page.getByLabel("Hasło", { exact: true }).fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText(/zablokowane/i)).toBeVisible();
    await page.getByLabel("E-mail").fill("n.zielinska@przyklad.pl");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText(/Potwierdź adres e-mail/)).toBeVisible();
  });

  test("logowanie, sesja w ciasteczku HttpOnly, brak tokenów w localStorage, wylogowanie", async ({
    page,
    context,
  }) => {
    const u = await newUser("auth");
    await login(page, u.email);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Cześć");
    const cookie = (await context.cookies()).find((c) => c.name === "seria_sesja");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    const ls = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    expect(ls).not.toContain(cookie!.value);
    await page.getByRole("button", { name: "Wyloguj" }).first().click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: "Wyloguj" });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await page.waitForURL(/\/logowanie/);
    const res = await page.request.get("/api/auth/session");
    expect(res.status()).toBe(401);
  });
});
