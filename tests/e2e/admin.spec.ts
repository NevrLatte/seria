import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD, login } from "./helpers";

test("administrator: konta, blokada i odblokowanie, propozycja ćwiczenia, dziennik", async ({ page }) => {
  await login(page, "ola.nowak@przyklad.pl", DEMO_PASSWORD);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Panel administratora" })).toBeVisible();
  const julia = page.locator("tr", { hasText: "julia.k@przyklad.pl" });
  await expect(julia).toContainText("Aktywne");

  await julia.getByRole("button", { name: "Więcej" }).click();
  await page.getByRole("button", { name: "Zablokuj konto" }).click();
  await page.getByRole("button", { name: "Zablokuj", exact: true }).click();
  await expect(julia).toContainText("Zablokowane");
  await julia.getByRole("button", { name: "Odblokuj" }).click();
  await expect(julia).toContainText("Aktywne");

  const prop = page.locator("section[aria-labelledby=propozycje] tr", { hasText: "Przysiad bułgarski" });
  await prop.getByRole("button", { name: "Akceptuj" }).click();
  await expect(prop).toHaveCount(0);

  await page.getByRole("tab", { name: "Dziennik zdarzeń" }).click();
  await expect(page.getByRole("tabpanel").locator("tbody")).toContainText("Akceptacja ćwiczenia");
  await expect(page.getByRole("tabpanel").locator("tbody")).toContainText("Blokada konta");
  await expect(page.getByRole("tabpanel").locator("tbody")).not.toContainText("haslo_hash");
});
