import { expect, test } from "@playwright/test";
import { activateTemplate, doSets, login, newUser } from "./helpers";

test("offline: aplikacja otwiera się bez sieci, trening zapisuje się lokalnie i synchronizuje po powrocie", async ({
  page,
  context,
}) => {
  const u = await newUser("offline");
  await login(page, u.email);
  await activateTemplate(page);
  await page.goto("/pulpit");
  // service worker przejmuje stronę i rozgrzewa pamięć podręczną ekranów
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30_000 });
  await page.waitForFunction(
    async () => {
      const keys = await caches.keys();
      for (const k of keys)
        if (k.endsWith("-pages") && (await (await caches.open(k)).match("/trening"))) return true;
      return false;
    },
    null,
    { timeout: 30_000 },
  );
  // pakiet offline w IndexedDB
  await page.goto("/trening");
  await expect(page.getByRole("button", { name: /Rozpocznij:/ })).toBeVisible();

  await context.setOffline(true);
  await page.goto("/historia").catch(() => undefined);
  await page.goto("/trening");
  await expect(page.getByRole("button", { name: /Rozpocznij:/ })).toBeVisible();
  await page.getByRole("button", { name: /Rozpocznij:/ }).click();
  await doSets(page, 2);
  await expect(page.getByText(/offline|niewysłan|Offline/).first()).toBeVisible();

  // ponowne uruchomienie offline zachowuje stan treningu
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Seria 1 wykonana" }).filter({ visible: true }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("checkbox", { name: "Seria 2 wykonana" }).filter({ visible: true }),
  ).toHaveAttribute("aria-checked", "true");

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect
    .poll(
      async () => {
        const r = await page.request.get("/api/workouts/active");
        if (!r.ok()) return -1;
        const w = (await r.json()).trening as {
          cwiczenia: { serie: { wykonano: string | null }[] }[];
        } | null;
        return w ? w.cwiczenia.flatMap((c) => c.serie).filter((s) => s.wykonano).length : 0;
      },
      { timeout: 30_000 },
    )
    .toBe(2);
});
