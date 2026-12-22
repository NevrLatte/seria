import { expect, test } from "@playwright/test";
import { db, login, newUser } from "./helpers";

test.describe("Bezpieczeństwo API", () => {
  test("mutacja bez nagłówka X-Seria jest odrzucana (CSRF)", async ({ page }) => {
    const u = await newUser("csrf");
    await login(page, u.email);
    const res = await page.request.patch("/api/profile", { data: { cel_tygodniowy: 5 } });
    expect(res.status()).toBe(403);
    expect((await res.json()).error.code).toBe("csrf");
  });

  test("cudzy trening i cudzy plan są niewidoczne (IDOR → 404)", async ({ page }) => {
    const u = await newUser("idor");
    await login(page, u.email);
    const ola = await db().uzytkownik.findUniqueOrThrow({ where: { email: "ola.nowak@przyklad.pl" } });
    const w = await db().trening.findFirstOrThrow({ where: { uzytkownik_id: ola.id } });
    const p = await db().plan.findFirstOrThrow({ where: { wlasciciel_id: ola.id, szablon: false } });
    expect((await page.request.get(`/api/workouts/${w.id}`)).status()).toBe(404);
    expect((await page.request.get(`/api/plans/${p.id}`)).status()).toBe(404);
    const del = await page.request.delete(`/api/history/${w.id}`, { headers: { "X-Seria": "1" } });
    expect(del.status()).toBe(404);
  });

  test("użytkownik bez roli admin nie ma dostępu do panelu", async ({ page }) => {
    const u = await newUser("nieadmin");
    await login(page, u.email);
    expect((await page.request.get("/api/admin/stats")).status()).toBe(403);
    expect((await page.request.get("/api/admin/users")).status()).toBe(403);
    await page.goto("/admin");
    await expect(page.getByText("Brak dostępu")).toBeVisible();
  });

  test("odpowiedzi API nie są buforowane", async ({ page }) => {
    const u = await newUser("cache");
    await login(page, u.email);
    const res = await page.request.get("/api/dashboard");
    expect(res.headers()["cache-control"]).toContain("no-store");
  });
});
