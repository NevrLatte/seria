import { expect, test, type APIRequestContext } from "@playwright/test";
import { db, newUser, login } from "./helpers";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:8025";

/** Czeka na e-mail do `to` w Mailpit i zwraca pierwszy link pasujący do `pattern`. */
async function mailLink(request: APIRequestContext, to: string, pattern: RegExp): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await res.json()) as { messages: { ID: string; Subject: string }[] };
    for (const m of list.messages ?? []) {
      const msg = (await (await request.get(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as {
        Text: string;
        HTML: string;
      };
      const hit = `${msg.Text}\n${msg.HTML}`.match(pattern);
      if (hit) return hit[0].replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Brak wiadomości do ${to}`);
}

test.describe("Nowy użytkownik", () => {
  test.beforeAll(async ({ request }) => {
    const ok = await request
      .get(`${MAILPIT}/api/v1/info`)
      .then((r) => r.ok())
      .catch(() => false);
    test.skip(!ok, "Mailpit nie działa – uruchom `docker compose up mailpit`");
  });

  test("rejestracja → weryfikacja e-mail w Mailpit → logowanie → cel tygodniowy → reset hasła → ponowne logowanie", async ({
    page,
    request,
  }) => {
    const email = `rejestracja-${Date.now()}@przyklad.pl`;
    await page.goto("/rejestracja");
    await page.getByLabel("Imię lub pseudonim").fill("Kasia");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Hasło", { exact: true }).fill("Pierwsze123!");
    await page.getByLabel("Powtórz hasło").fill("Pierwsze123!");
    await page.getByRole("button", { name: "Utwórz konto" }).click();
    await expect(page.getByText(/wysłaliśmy na niego link/)).toBeVisible();

    // niepotwierdzone konto nie loguje się
    await page.goto("/logowanie");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Hasło", { exact: true }).fill("Pierwsze123!");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText(/Potwierdź adres e-mail/)).toBeVisible();

    const verify = await mailLink(request, email, /http[^\s"<]+\/weryfikacja\?token=[^\s"<]+/);
    await page.goto(verify.replace(/^https?:\/\/[^/]+/, ""));
    await expect(page.getByRole("link", { name: "Zaloguj się" })).toBeVisible();

    await login(page, email, "Pierwsze123!");
    const u = await db().uzytkownik.findUniqueOrThrow({ where: { email } });
    expect(u.rola).toBe("uzytkownik");
    expect(u.status).toBe("aktywne");

    await page.goto("/ustawienia");
    await page.getByLabel("Cel tygodniowy").selectOption("5");
    await page.getByRole("button", { name: "Zapisz profil" }).click();
    await expect
      .poll(async () => (await db().uzytkownik.findUniqueOrThrow({ where: { email } })).cel_tygodniowy)
      .toBe(5);

    // reset hasła (z wylogowanego kontekstu)
    await page.context().clearCookies();
    await page.goto("/reset-hasla");
    await page.getByLabel("E-mail").fill(email);
    await page.getByRole("button", { name: "Wyślij link" }).click();
    const reset = await mailLink(request, email, /http[^\s"<]+\/nowe-haslo\?token=[^\s"<]+/);
    await page.goto(reset.replace(/^https?:\/\/[^/]+/, ""));
    await page.getByLabel("Nowe hasło").fill("Drugie456!");
    await page.getByLabel("Powtórz hasło").fill("Drugie456!");
    await page.getByRole("button", { name: "Zapisz hasło" }).click();
    await page.waitForURL(/\/logowanie/);
    // stare hasło już nie działa, nowe tak
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Hasło", { exact: true }).fill("Pierwsze123!");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText("Nieprawidłowy e-mail lub hasło")).toBeVisible();
    await page.getByLabel("Hasło", { exact: true }).fill("Drugie456!");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await page.waitForURL(/\/pulpit/);
  });

  test("rejestracja nie zdradza istniejącego konta i nie pozwala nadać roli admina", async ({ page }) => {
    const res = await page.request.post("/api/auth/register", {
      headers: { "X-Seria": "1" },
      data: {
        nazwa: "Haker",
        email: "ola.nowak@przyklad.pl",
        haslo: "Cokolwiek123!",
        haslo2: "Cokolwiek123!",
      },
    });
    expect(res.status()).toBe(200);
    const fresh = `admin-proba-${Date.now()}@przyklad.pl`;
    const res2 = await page.request.post("/api/auth/register", {
      headers: { "X-Seria": "1" },
      data: { nazwa: "Haker", email: fresh, haslo: "Cokolwiek123!", haslo2: "Cokolwiek123!", rola: "admin" },
    });
    expect(res2.status()).toBe(400); // nieznane pole odrzucone
    expect(await db().uzytkownik.count({ where: { email: fresh } })).toBe(0);
  });
});

test("biblioteka: wyszukiwanie bez polskich znaków, filtr partii, propozycja ćwiczenia niewidoczna publicznie", async ({
  page,
}) => {
  const u = await newUser("katalog");
  await login(page, u.email);
  await page.goto("/cwiczenia");
  await page.getByPlaceholder("Szukaj po nazwie, np. wyciskanie").fill("WYCISKANIE ZOLNIERSKIE");
  const link = page
    .getByRole("link", { name: /Wyciskanie żołnierskie/ })
    .filter({ visible: true })
    .first();
  await expect(link).toBeVisible();
  await page.getByPlaceholder("Szukaj po nazwie, np. wyciskanie").fill("");
  await page.getByRole("group", { name: "Partia mięśniowa" }).getByRole("button", { name: "Nogi" }).click();
  await expect(page).toHaveURL(/grupa=/);
  await expect(
    page
      .getByRole("link", { name: /Przysiad ze sztangą/ })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Wyciskanie sztangi leżąc/ }).filter({ visible: true }),
  ).toHaveCount(0);

  await page.goto("/cwiczenia/zaproponuj");
  const name = `Wiosłowanie testowe ${Date.now()}`;
  await page.getByLabel("Nazwa").fill(name);
  await page.getByLabel("Sprzęt").selectOption({ label: "Hantle" });
  await page.getByRole("group", { name: "Mięśnie główne" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Wyślij propozycję" }).click();
  await expect
    .poll(async () => (await db().cwiczenie.findFirst({ where: { nazwa: name } }))?.status)
    .toBe("oczekuje");
  // propozycja nie jest widoczna w publicznym katalogu
  const other = await newUser("katalog2");
  const ctx = await page.context().browser()!.newContext();
  const p2 = await ctx.newPage();
  await login(p2, other.email);
  const list = await p2.request.get(`/api/exercises?q=${encodeURIComponent(name)}`);
  expect(JSON.stringify(await list.json())).not.toContain(name);
  await ctx.close();
});

test("gotowy plan: dodanie do moich planów i aktywacja; szablon źródłowy bez zmian", async ({ page }) => {
  const u = await newUser("szablon");
  await login(page, u.email);
  const tpl = await db().plan.findFirstOrThrow({
    where: { szablon: true, nazwa: "Hantle w domu" },
    include: { dni: true },
  });
  await page.goto(`/gotowe-plany/${tpl.id}`);
  await page.getByRole("button", { name: "Dodaj do moich planów" }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/moje-plany/);
  const copy = await db().plan.findFirstOrThrow({
    where: { wlasciciel_id: u.id, plan_zrodlowy_id: tpl.id },
    include: { dni: true },
  });
  expect(copy.dni).toHaveLength(tpl.dni.length);
  await page.getByRole("button", { name: "Aktywuj plan" }).filter({ visible: true }).first().click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: /Aktywuj/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect
    .poll(async () =>
      db().realizacjaPlanu.count({ where: { uzytkownik_id: u.id, aktywna: true, plan_id: copy.id } }),
    )
    .toBe(1);
  const after = await db().plan.findUniqueOrThrow({ where: { id: tpl.id } });
  expect(after.wersja).toBe(tpl.wersja);
  expect(after.wlasciciel_id).toBeNull();
});
