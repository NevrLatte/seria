import { expect, test } from "@playwright/test";
import { activateTemplate, doSets, login, newUser } from "./helpers";

test("mobile 390 px: pasek kart, trening z krokowymi polami i zakończenie", async ({ page }) => {
  const u = await newUser("mobile");
  await login(page, u.email);
  await activateTemplate(page);
  await page.goto("/pulpit");
  const nav = page.getByRole("navigation", { name: /Nawigacja/i }).last();
  await expect(nav).toBeVisible();
  // brak poziomego przewijania strony
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.goto("/trening");
  await page.getByRole("button", { name: /Rozpocznij:/ }).click();
  // krokowe pole: „+” podnosi ciężar o krok
  await page.getByRole("button", { name: "Ciężar, seria 1: więcej" }).filter({ visible: true }).click();
  await expect(page.getByLabel("Ciężar, seria 1", { exact: true }).filter({ visible: true })).toHaveValue(
    "2,5",
  );
  await doSets(page, 2);
  await page
    .getByRole("button", { name: /^Zakończ( trening)?$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Zakończ i zapisz" }).click();
  await page.waitForURL(/\/trening\/podsumowanie/);
  await expect(page.getByText(/Wykonane serie/)).toBeVisible({ timeout: 20_000 });
});
