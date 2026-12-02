# SERIA – etap 1 z 6: Fundament: konta i baza ćwiczeń

> **Rekonstrukcja.** Rzeczywista historia commitów nie zawiera kolejnych, samodzielnie działających wersji (kod powstał warstwami w krótkim czasie). Ten etap odtworzono z wersji końcowej: zawiera dokładnie ten sam kod, z którego usunięto funkcje dodawane w późniejszych etapach. Opis całego podziału: `ETAPY.md`.

## Opis

Szkielet aplikacji: konfiguracja Next.js, TypeScript, Tailwind i Prisma, pełny schemat bazy na podstawie diagramu ERD (19 tabel) z migracjami, seed z kontami demonstracyjnymi i bazą ćwiczeń, zestaw komponentów interfejsu oraz kompletne uwierzytelnianie. Po zalogowaniu działa pulpit powitalny i przeglądanie bazy ćwiczeń.

## Funkcjonalności

- Projekt Next.js 15 (App Router), TypeScript strict, Tailwind CSS 4, ESLint i Prettier.
- Schemat PostgreSQL/Prisma całej aplikacji (19 tabel, na podstawie diagramu ERD) i migracje.
- Seed: 6 fikcyjnych kont demonstracyjnych, słowniki (partie, sprzęt) i 23 ćwiczenia z opisem techniki.
- Rejestracja z potwierdzeniem adresu e-mail (link wysyłany przez SMTP, lokalnie Mailpit) i ponowną wysyłką linku.
- Logowanie z opcją „Zapamiętaj mnie”, wylogowanie, reset hasła przez e-mail.
- Sesje w ciasteczkach httpOnly, ochrona CSRF (nagłówek X-Seria + kontrola Origin), limity prób logowania i rejestracji, nagłówki bezpieczeństwa.
- Ekrany aplikacji dostępne tylko po zalogowaniu: każde żądanie API sprawdza sesję na serwerze, a strona główna przekierowuje do pulpitu albo logowania.
- Układ aplikacji: boczna nawigacja na komputerze, dolny pasek na telefonie, menu konta.
- Pulpit powitalny z danymi konta (e-mail, cel tygodniowy, strefa czasowa).
- Baza ćwiczeń: wyszukiwanie po nazwie, filtr sprzętu i partii mięśniowej, szczegóły ćwiczenia (mięśnie główne i pomocnicze, kroki techniki).

Jeszcze nie ma: planów treningowych, rejestrowania treningów, historii, postępów, ustawień konta, panelu administratora i trybu PWA. Następny etap: Etap 2 – Plany treningowe.

## Uruchomienie

Wymagania: Node.js ≥ 20.18, PostgreSQL 16, Mailpit (podgląd e-maili, potrzebny do rejestracji i resetu hasła).

Baza i Mailpit z Dockera (jeśli nie masz ich lokalnie):

```bash
docker run -d --name seria-db -e POSTGRES_USER=seria -e POSTGRES_PASSWORD=seria -p 5432:5432 postgres:16-alpine
docker run -d --name seria-mail -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Aplikacja:

```bash
cp .env.example .env  # najpierw .env, potem npm ci (klient Prisma zapamiętuje wtedy plik .env dla seeda)
npm ci
npm run db:migrate    # tworzy bazę seria_etap_01 i tabele
npm run db:seed       # dane demonstracyjne (można uruchamiać wielokrotnie)
npm run dev           # http://localhost:3000
```

Wersja produkcyjna: `npm run build && npm start`.

Każdy etap ma własną bazę (`seria_etap_01`), więc etapy nie nadpisują sobie danych ani bazy oryginalnego projektu. Aby uruchomić kilka etapów naraz, zmień port, np. `npx next dev -p 3001`, i ustaw ten sam port w `APP_URL` w `.env` (serwer sprawdza nagłówek `Origin`).

## Komendy

| Komenda | Opis |
|---|---|
| `npm run dev` | Serwer deweloperski. |
| `npm run build` | `prisma generate` + build produkcyjny. |
| `npm start` | Serwer produkcyjny (port 3000). |
| `npm run typecheck` | TypeScript bez emisji. |
| `npm run lint` | ESLint. |
| `npm run db:migrate` | Migracje bazy. |
| `npm run db:seed` | Dane demonstracyjne. |

## Konta demonstracyjne

Dane są fikcyjne. Hasło wszystkich kont: `Demo123!seria` (wartość `SEED_DEMO_PASSWORD` z `.env`).

| Konto | Stan w tym etapie |
|---|---|
| `ola.nowak@przyklad.pl` | główne konto demo (ma już rolę administratora, panel pojawi się w etapie 5) |
| `marek.w@przyklad.pl` | zwykły użytkownik |
| `julia.k@przyklad.pl` | zwykły użytkownik |
| `nowy@przyklad.pl` | puste konto |
| `t.lewandowski@przyklad.pl` | zablokowane – logowanie odrzucone |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail – logowanie odrzucone |

## Co pokazać

1. Rejestracja nowego konta → link w Mailpit (http://localhost:8025) → potwierdzenie → logowanie.
2. „Nie pamiętam hasła” → link w Mailpit → ustawienie nowego hasła.
3. Logowanie jako `ola.nowak@przyklad.pl` → pulpit powitalny.
4. Ćwiczenia → wyszukaj „przysiad”, przełącz partię i sprzęt → otwórz „Przysiad ze sztangą”.
5. Próba logowania na konto zablokowane i niepotwierdzone (czytelne komunikaty).
