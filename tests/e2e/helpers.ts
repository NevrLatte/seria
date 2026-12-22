import { hash } from "@node-rs/argon2";
import { PrismaClient } from "@prisma/client";
import { expect, type Page } from "@playwright/test";
import { testDbUrl } from "../env";

export const PASSWORD = "Test123!seria";
export const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "Demo123!seria";

let prisma: PrismaClient | null = null;
export function db() {
  prisma ??= new PrismaClient({ datasources: { db: { url: testDbUrl() } } });
  return prisma;
}

/** Nowe, potwierdzone konto testowe (fikcyjne dane). */
export async function newUser(prefix: string) {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@przyklad.pl`;
  const u = await db().uzytkownik.create({
    data: {
      email,
      nazwa_wyswietlana: `Test ${prefix}`,
      haslo_hash: await hash(PASSWORD, { algorithm: 2 }),
      status: "aktywne",
      email_zweryfikowano: new Date(),
    },
  });
  return { id: u.id, email };
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/logowanie");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await page.waitForURL(/\/pulpit/);
}

/** Kopiuje gotowy plan i aktywuje go (przez API, w sesji strony). */
export async function activateTemplate(page: Page, name = "FBW dla początkujących") {
  const tpl = await db().plan.findFirstOrThrow({ where: { szablon: true, nazwa: name } });
  const h = { "X-Seria": "1" };
  const copy = await page.request.post(`/api/plans/${tpl.id}/copy`, { data: {}, headers: h });
  expect(copy.ok()).toBeTruthy();
  const plan = (await copy.json()).plan as { id: string };
  const act = await page.request.post(`/api/plans/${plan.id}/activate`, {
    data: { zastap: true },
    headers: h,
  });
  expect(act.ok()).toBeTruthy();
  return plan.id;
}

/** Uzupełnia ciężar (gdy pusty) i zaznacza `count` pierwszych widocznych serii bieżącego ćwiczenia. */
export async function doSets(page: Page, count: number, kg = "40") {
  for (let i = 0; i < count; i++) {
    const box = page
      .getByRole("checkbox", { name: `Seria ${i + 1} wykonana` })
      .filter({ visible: true })
      .first();
    await box.waitFor(); // ekran treningu renderuje się asynchronicznie (IndexedDB)
    if ((await box.getAttribute("aria-checked")) === "true") continue;
    const field = page
      .getByLabel(`Ciężar, seria ${i + 1}`, { exact: true })
      .filter({ visible: true })
      .first();
    if ((await field.count()) && !(await field.inputValue())) {
      await field.fill(kg);
      await field.press("Enter");
      await expect(field).not.toHaveValue("");
    }
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "true");
  }
}
