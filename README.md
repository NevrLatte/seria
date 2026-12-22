# SERIA – etap 5 z 6: Konto i administracja

> **Rekonstrukcja.** Rzeczywista historia commitów nie zawiera kolejnych, samodzielnie działających wersji (kod powstał warstwami w krótkim czasie). Ten etap odtworzono z wersji końcowej: zawiera dokładnie ten sam kod, z którego usunięto funkcje dodawane w późniejszych etapach. Opis całego podziału: `ETAPY.md`.

## Opis

Aplikacja staje się kompletna funkcjonalnie: użytkownik zarządza swoim kontem i danymi, może zaproponować nowe ćwiczenie, a administrator moderuje bazę, zarządza kontami i gotowymi planami. Wszystkie akcje administratora trafiają do dziennika zdarzeń.

## Dodane w tym etapie

- Ustawienia: profil (nazwa, cel tygodniowy, strefa czasowa, domyślna przerwa), zmiana hasła, eksport wszystkich danych do JSON, usunięcie konta, informacja o danych zapisanych na urządzeniu.
- Propozycja nowego ćwiczenia przez użytkownika i lista własnych propozycji.
- Panel administratora: statystyki, użytkownicy (blokowanie, odblokowanie), baza ćwiczeń (edycja, ukrywanie, akceptacja lub odrzucenie propozycji z powodem), gotowe plany (tworzenie i edycja), dziennik zdarzeń.
- Rola administratora sprawdzana na serwerze (`requireAdmin`), wymagane aktywne konto, bez dostępu do prywatnych notatek i pomiarów.
- Link „Administracja” w nawigacji tylko dla administratora.
- Seed: oczekujące propozycje ćwiczeń (np. „Face pull na wyciągu”).

Jeszcze nie ma: trybu PWA (instalacja, service worker, start bez sieci), testów automatycznych, plików Docker i dokumentacji w `docs/`. Następny etap: Etap 6 – PWA, testy i wdrożenie (wersja końcowa).

Zapis offline działa w otwartej karcie (np. po przełączeniu DevTools → Network → Offline). Uruchomienie aplikacji od zera bez sieci wymaga service workera, który dochodzi w etapie 6.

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
npm run db:migrate    # tworzy bazę seria_etap_05 i tabele
npm run db:seed       # dane demonstracyjne (można uruchamiać wielokrotnie)
npm run dev           # http://localhost:3000
```

Wersja produkcyjna: `npm run build && npm start`.

Każdy etap ma własną bazę (`seria_etap_05`), więc etapy nie nadpisują sobie danych ani bazy oryginalnego projektu. Aby uruchomić kilka etapów naraz, zmień port, np. `npx next dev -p 3001`, i ustaw ten sam port w `APP_URL` w `.env` (serwer sprawdza nagłówek `Origin`).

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
| `ola.nowak@przyklad.pl` | administrator i główne konto demo: historia, aktywny plan, pomiary |
| `marek.w@przyklad.pl` | zwykły użytkownik (brak sekcji Administracja) |
| `julia.k@przyklad.pl` | zwykły użytkownik |
| `nowy@przyklad.pl` | puste konto |
| `t.lewandowski@przyklad.pl` | zablokowane |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail |

## Co pokazać

1. Logowanie jako `ola.nowak@przyklad.pl` → Ustawienia: zmiana celu tygodniowego, eksport danych.
2. Ćwiczenia → „Zaproponuj ćwiczenie”.
3. Administracja → propozycje: „Akceptuj” przy „Face pull na wyciągu” albo „Odrzuć” z powodem → „Dziennik zdarzeń”.
4. Dla porównania logowanie jako `marek.w@przyklad.pl`: brak sekcji Administracja.
