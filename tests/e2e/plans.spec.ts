import { expect, test } from "@playwright/test";
import { db, login, newUser } from "./helpers";

test("edytor planu: walidacja, ćwiczenie z bazy, nadpisanie tygodnia, zapis; ekran postępów", async ({
  page,
}) => {
  const u = await newUser("edytor");
  await login(page, u.email);
  await page.goto("/moje-plany/nowy");

  // pusty plan nie przechodzi walidacji
  await page.getByRole("button", { name: "Zapisz plan" }).click();
  await expect(page.getByRole("region", { name: "Nowy plan" }).getByRole("alert")).toBeVisible();

  await page.getByLabel("Nazwa planu").fill("Mój plan testowy");
  await page.getByRole("button", { name: "Dodaj ćwiczenie z bazy" }).click();
  await page.getByPlaceholder("Szukaj, np. przysiad").fill("przysiad");
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: /Przysiad/ })
    .first()
    .click();

  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Tygodnie/ }) });
  await expect(row).toHaveCount(1);
  await row.getByLabel("Ciężar").fill("60");

  // nadpisanie 2. tygodnia: 5 powtórzeń
  await row.getByRole("button", { name: /^Tygodnie/ }).click();
  await page.getByLabel("Tydzień 2: powtórzenia").fill("5");
  await page.keyboard.press("Escape");
  await expect(row.getByRole("button", { name: "Tygodnie (1)" })).toBeVisible();

  await page.getByRole("button", { name: "Zapisz plan" }).click();
  await page.waitForURL(/\/moje-plany\?plan=/);

  const plan = await db().plan.findFirstOrThrow({
    where: { wlasciciel_id: u.id, nazwa: "Mój plan testowy" },
    include: { dni: { include: { cwiczenia: { include: { tygodnie: true } } } } },
  });
  const ex = plan.dni[0].cwiczenia[0];
  expect(ex.docelowe_serie).toBe(3);
  expect(ex.docelowe_powtorzenia).toBe(10);
  expect(Number(ex.docelowy_ciezar_kg)).toBe(60);
  expect(ex.tygodnie.map((t) => [t.tydzien, t.docelowe_powtorzenia])).toEqual([[2, 5]]);

  // postępy nowego konta: pusty stan bez błędu
  await page.goto("/postepy");
  await expect(page.getByText("Brak danych do wykresów")).toBeVisible();
});
