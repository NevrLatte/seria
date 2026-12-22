# SERIA

Aplikacja PWA do planowania i rejestrowania treningów siłowych: biblioteka ćwiczeń, gotowe i własne plany z progresją i periodyzacją, trening działający offline, historia z eksportem CSV, postępy (e1RM, rekordy, serie na partię, pomiary) oraz panel administratora.

Stos: Next.js 15 (App Router) · React 19 · TypeScript (strict) · PostgreSQL 16 + Prisma 6 · Tailwind CSS 4 · React Hook Form + Zod · TanStack Query · Recharts · Dexie (IndexedDB) · własny service worker · Vitest · Playwright.

## Spis treści

- [Szybki start (Docker)](#szybki-start-docker)
- [Uruchomienie lokalne do pracy nad kodem](#uruchomienie-lokalne-do-pracy-nad-kodem)
- [Komendy](#komendy)
- [Testy](#testy)
- [Konta demonstracyjne i scenariusz prezentacji](#konta-demonstracyjne-i-scenariusz-prezentacji)
- [Wdrożenie na serwer HTTPS](#wdrożenie-na-serwer-https)
- [Instalacja na telefonie](#instalacja-na-telefonie)
- [Dokumentacja](#dokumentacja)

## Szybki start (Docker)

Wymagany Docker z Compose v2.

```bash
docker compose up --build
```

Compose uruchamia kolejno:

- PostgreSQL 16,
- Mailpit (podgląd wysłanych e-maili),
- jednorazowy kontener z migracjami i seedem demonstracyjnym,
- aplikację.

| Usługa | Adres |
|---|---|
| Aplikacja | http://localhost:3000 |
| Mailpit (e-maile weryfikacyjne i resetu) | http://localhost:8025 |
| PostgreSQL | `localhost:5432`, użytkownik i hasło `seria` |

Zmienne można nadpisać w pliku `.env` obok `docker-compose.yml`:

| Zmienna | Domyślnie | Opis |
|---|---|---|
| `POSTGRES_PASSWORD` | `seria` | Hasło bazy. |
| `SEED_DEMO_PASSWORD` | `Demo123!seria` | Hasło kont demo. |
| `SEED_DEMO` | `1` | `0` pomija seed demonstracyjny. |
| `APP_URL` | `http://localhost:3000` | Adres publiczny. |
| `APP_PORT`, `DB_PORT`, `MAILPIT_PORT`, `SMTP_PORT_HOST` | `3000`, `5432`, `8025`, `1025` | Porty na hoście, gdy domyślne są zajęte. |

Za firmowym proxy z inspekcją TLS dodaj certyfikat CA do budowania: `docker build --secret id=extra_ca,src=ca.crt .`

## Uruchomienie lokalne do pracy nad kodem

Wymagania: Node.js ≥ 20.18 (testowane na 22), PostgreSQL 16, Mailpit (opcjonalnie, do e-maili).

```bash
# 1. konfiguracja (przed instalacją: klient Prisma zapamiętuje wtedy położenie pliku .env)
cp .env.example .env          # domyślne wartości pasują do bazy i Mailpit z kroku 3

# 2. zależności
npm install

# 3. sama baza i Mailpit z Dockera (albo własny PostgreSQL)
docker compose up -d db mailpit   # tworzy też bazę seria_test

# 4. migracje i dane demo
npm run db:migrate
npm run db:seed

# 5. serwer deweloperski
npm run dev                   # http://localhost:3000
```

Bez Dockera utwórz bazy ręcznie: `createdb -O seria seria` i `createdb -O seria seria_test`.

Service worker rejestruje się domyślnie tylko w buildzie produkcyjnym. Tryb offline sprawdzaj przez `npm run build && npm start` (w trybie dev można go włączyć parametrem `?sw`).

### Zmienne środowiskowe (`.env.example`)

| Zmienna | Opis |
|---|---|
| `DATABASE_URL` | Baza aplikacji. |
| `TEST_DATABASE_URL` | Osobna baza testów. **Jest czyszczona** przez testy i musi być inna niż `DATABASE_URL` (testy to sprawdzają). |
| `APP_URL` | Publiczny adres: linki w e-mailach i kontrola nagłówka `Origin`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Wysyłka e-maili (lokalnie Mailpit: `localhost:1025`). |
| `SEED_DEMO_PASSWORD` | Hasło kont demonstracyjnych. Seed nie zawiera haseł w kodzie. |
| `SEED_ADMIN_EMAIL` | E-mail konta administratora demo. |

Seed demonstracyjny odmawia działania przy `NODE_ENV=production`, chyba że ustawiono `SEED_ALLOW=1` (tylko dla instancji demo).

## Komendy

| Komenda | Opis |
|---|---|
| `npm run dev` | Serwer deweloperski. |
| `npm run build` | `prisma generate` + build produkcyjny. |
| `npm start` | Serwer produkcyjny (port 3000). |
| `npm run typecheck` | TypeScript bez emisji. |
| `npm run lint` | ESLint. |
| `npm run db:migrate` | `prisma migrate deploy` (migracje w `prisma/migrations`). |
| `npm run db:seed` | Seed demo (idempotentny, można uruchamiać wielokrotnie). |
| `npm run db:reset -- --tak` | Usuwa **wszystkie dane** z bazy `DATABASE_URL`, wdraża migracje i seed (zablokowane w produkcji). |
| `npm run icons` | Generuje ikony PWA z `public/icons/icon.svg`. |
| `npm test` | Wszystkie testy Vitest (jednostkowe + integracyjne). |
| `npm run test:unit` / `test:integration` / `test:e2e` | Wybrane grupy testów. |

## Testy

```bash
npm run test:unit          # metryki, formatowanie, walidacja – bez bazy
npm run test:integration   # czyści i zasila TEST_DATABASE_URL, potem testuje logikę na prawdziwej bazie
npm run build && npm run test:e2e   # Playwright: własny serwer na porcie 3100 + baza testowa
```

- Testy E2E wymagają buildu produkcyjnego i Chromium dla Playwright (`npx playwright install chromium`, jeśli nie ma go w systemie).
- Test rejestracji używa Mailpit (`MAILPIT_URL`, domyślnie `http://127.0.0.1:8025`). Bez Mailpit zostaje pominięty.

Wyniki ostatniego przebiegu i lista testów na fizycznych urządzeniach: [`docs/qa-report.md`](docs/qa-report.md).

## Konta demonstracyjne i scenariusz prezentacji

Dane są fikcyjne. Hasło wszystkich kont to wartość `SEED_DEMO_PASSWORD` (w Dockerze domyślnie `Demo123!seria`).

| Konto | Rola / stan |
|---|---|
| `ola.nowak@przyklad.pl` | administrator, a zarazem główne konto demo: około 20 tygodni historii, aktywny plan „Góra / Dół — moja wersja”, plany w różnych stanach, pomiary |
| `marek.w@przyklad.pl` | użytkownik, aktywny „FBW dla początkujących” (3 tygodnie historii) |
| `julia.k@przyklad.pl` | użytkownik |
| `nowy@przyklad.pl` | puste konto (stany puste) |
| `t.lewandowski@przyklad.pl` | zablokowane |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail |

Proponowany przebieg (około 10 minut):

1. **Logowanie** jako `ola.nowak@przyklad.pl`. Pulpit pokazuje plan na dziś, objętość, cel tygodnia, rekordy i wykres.
2. **Kopiowanie planu**: Gotowe plany → „Push / Pull / Legs” → podgląd tygodnia → „Dostosuj przed dodaniem”. Zmień ćwiczenie lub kolejność, zapisz. Szablon systemowy pozostaje bez zmian.
3. **Aktywny trening**: Trening → „Rozpocznij: …” (następny dzień planu). Wpisz ciężar i powtórzenia, odhacz serię (timer przerwy), dodaj rozgrzewkę i notatkę, przejdź do następnego ćwiczenia. Odśwież stronę: stan zostaje.
4. **Zapis offline**: DevTools → Network → Offline (lub tryb samolotowy na telefonie). Odhacz kolejne serie i zakończ trening, pojawia się podsumowanie tymczasowe. Przywróć sieć: status „Zsynchronizowano”, trening w Historii, nowe rekordy w podsumowaniu.
5. **Postępy**: wybierz ćwiczenie i zakres (12 tyg.). Widać wykres e1RM, rekordy, serie na partię i masę ciała. Historia: kalendarz, szczegóły, „Eksport CSV”.
6. **Administrator**: na tym samym koncie wejdź w „Administracja”. Propozycje → „Akceptuj” przy „Face pull” lub „Odrzuć” z powodem. Zakładka „Dziennik zdarzeń” pokazuje decyzję. Dla porównania zaloguj się jako `marek.w@przyklad.pl`: brak sekcji Administracja.

## Wdrożenie na serwer HTTPS

PWA (service worker, instalacja) i ciasteczka `Secure` wymagają HTTPS. Przykład na jednym serwerze z Dockerem i reverse proxy z automatycznym certyfikatem (Caddy):

1. Skopiuj repozytorium na serwer i utwórz `.env`:
   ```bash
   POSTGRES_PASSWORD=<silne-haslo>
   APP_URL=https://seria.twoja-domena.pl
   SEED_DEMO=0                 # produkcja bez kont demo
   ```
2. W `docker-compose.yml` ustaw prawdziwy SMTP dla usługi `app` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE=true`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`) i usuń usługę `mailpit`.
3. `docker compose up -d --build`. Aplikacja słucha na `127.0.0.1:3000`.
4. Reverse proxy, np. `/etc/caddy/Caddyfile`:
   ```
   seria.twoja-domena.pl {
       reverse_proxy 127.0.0.1:3000
   }
   ```
   Przy nginx przekaż nagłówki `Host` i `X-Forwarded-Host` (kontrola `Origin` dla CSRF).
5. Pierwsze konto administratora: zarejestruj się w aplikacji, potwierdź e-mail, potem nadaj rolę w bazie:
   ```bash
   docker compose exec db psql -U seria -c "UPDATE uzytkownicy SET rola='admin' WHERE email='twoj@email.pl';"
   ```
6. Kopie zapasowe: `docker compose exec db pg_dump -U seria seria > backup.sql`.

Aplikacja działa jako jedna instancja: limiter zapytań trzyma liczniki w pamięci procesu. Szczegóły w [`docs/architecture.md`](docs/architecture.md).

Aplikacja nie została opublikowana na zewnętrznym hostingu. Konfiguracja jest gotowa do wdrożenia.

## Instalacja na telefonie

Instalacja PWA nie jest pobraniem APK ani instalacją ze sklepu.

- **Android (Chrome, Edge, Samsung Internet)**: otwórz adres HTTPS i zaloguj się, potem Ustawienia → Aplikacja → „Zainstaluj” (albo menu przeglądarki → „Zainstaluj aplikację”).
- **iOS / iPadOS (Safari)**: przycisk Udostępnij → „Do ekranu początkowego”. Instrukcja jest też w Ustawieniach aplikacji.
- Tryb offline działa po pierwszym zalogowaniu online. Aplikacja pobiera wtedy pakiet danych (aktywny plan, biblioteka, poprzednie wyniki). Ograniczenia platform opisuje [`docs/architecture.md`](docs/architecture.md#ograniczenia-platform).

## Dokumentacja

| Plik | Zawartość |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | Architektura, decyzje, proces treningowy, PWA, offline i synchronizacja, bezpieczeństwo. |
| [`docs/data-dictionary.md`](docs/data-dictionary.md) | Tabele, kolumny, ograniczenia, zmiany względem ERD, definicje metryk. |
| [`docs/erd.mmd`](docs/erd.mmd) | Diagram ERD (Mermaid). |
| [`docs/api.md`](docs/api.md) | Endpointy, kody błędów, limity, protokół synchronizacji. |
| [`docs/requirements-traceability.md`](docs/requirements-traceability.md) | Macierz zgodności wymagań z implementacją i testami. |
| [`docs/qa-report.md`](docs/qa-report.md) | Wyniki testów, naprawione błędy, obszary niezweryfikowane. |

Migracje: `prisma/migrations/` (schemat oraz ograniczenia CHECK, UNIQUE i wyzwalacze). Seed: `prisma/seed.ts`.
