import { expect, test } from "@playwright/test";
import { activateTemplate, doSets, login, newUser } from "./helpers";

test("trening wg planu: start, serie, przerwa, zakończenie, podsumowanie, historia, CSV", async ({
  page,
}) => {
  const u = await newUser("trening");
  await login(page, u.email);
  await activateTemplate(page);
  await page.goto("/trening");
  await page.getByRole("button", { name: /Rozpocznij:/ }).click();

  const checks = page.getByRole("checkbox", { name: /wykonana/ });
  await expect(checks.first()).toBeVisible();
  const total = await checks.count();
  expect(total).toBeGreaterThanOrEqual(3);
  await doSets(page, 1);
  await expect(page.getByText(/Przerwa/).first()).toBeVisible();
  await doSets(page, total); // pozostałe serie (już wykonane są pomijane przez sprawdzenie stanu)

  await page
    .getByRole("button", { name: /^Zakończ( trening)?$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Zakończ i zapisz" }).click();
  await page.waitForURL(/\/trening\/podsumowanie/);
  await expect(page.getByText("Dzień planu zaliczony")).toBeVisible({ timeout: 20_000 });

  await page.goto("/historia");
  await expect(page.getByText(/1 trening/)).toBeVisible();
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Eksport CSV" }).first().click(),
  ]);
  const csv = await (await dl.createReadStream()).toArray();
  const text = Buffer.concat(csv).toString("utf8");
  expect(text).toContain("ID treningu;ID serii;Data");
  expect(text.split("\r\n").length).toBeGreaterThan(total);
});
