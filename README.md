# SERIA – etap 3 z 6: Trening offline-first

> **Rekonstrukcja.** Rzeczywista historia commitów nie zawiera kolejnych, samodzielnie działających wersji (kod powstał warstwami w krótkim czasie). Ten etap odtworzono z wersji końcowej: zawiera dokładnie ten sam kod, z którego usunięto funkcje dodawane w późniejszych etapach. Opis całego podziału: `ETAPY.md`.

## Opis

Najważniejsza funkcja aplikacji: rejestrowanie treningu na siłowni, także bez internetu. Trening zapisuje się lokalnie w IndexedDB, a zmiany trafiają do kolejki i synchronizują się z serwerem, gdy sieć wróci. Po zakończeniu widać podsumowanie z rekordami i propozycją progresji. To największy etap, bo zapis treningu i synchronizacja to w kodzie jeden mechanizm (trening zapisuje się wyłącznie przez kolejkę synchronizacji).

## Dodane w tym etapie

- Lokalna baza IndexedDB (Dexie) i kolejka zmian (outbox) z endpointem `/api/sync`.
- Pakiet offline: plany, ćwiczenia i dane potrzebne do treningu pobierane z góry; sesja i dane zapytań zapamiętywane na czas braku sieci.
- Ekran startu treningu: następny dzień planu albo trening pusty; wznowienie przerwanego treningu.
- Ekran treningu: serie z ciężarem i powtórzeniami (lub czasem), odhaczanie, timer przerwy, serie rozgrzewkowe, RPE, notatki, dodawanie ćwiczeń.
- Zakończenie i podsumowanie: czas, objętość, nowe rekordy (1RM, e1RM, powtórzenia, czas).
- Automatyczna progresja według reguł planu, z możliwością odrzucenia propozycji.
- Wykrywanie konfliktów synchronizacji i okno wyboru wersji.
- Wskaźnik synchronizacji w nawigacji i komunikaty o pracy bez sieci.
- Karta ćwiczenia pokazuje rekord i ostatni trening.
- Pulpit: przycisk rozpoczęcia lub wznowienia treningu.
- Seed: historia treningów (Ola około 20 tygodni, Marek 3 tygodnie, Julia, Tomasz).

Jeszcze nie ma: historii treningów, wykresów postępów, pomiarów ciała, ustawień konta, panelu administratora i trybu PWA. Następny etap: Etap 4 – Historia, postępy i pulpit.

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
npm run db:migrate    # tworzy bazę seria_etap_03 i tabele
npm run db:seed       # dane demonstracyjne (można uruchamiać wielokrotnie)
npm run dev           # http://localhost:3000
```

Wersja produkcyjna: `npm run build && npm start`.

Każdy etap ma własną bazę (`seria_etap_03`), więc etapy nie nadpisują sobie danych ani bazy oryginalnego projektu. Aby uruchomić kilka etapów naraz, zmień port, np. `npx next dev -p 3001`, i ustaw ten sam port w `APP_URL` w `.env` (serwer sprawdza nagłówek `Origin`).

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
| `ola.nowak@przyklad.pl` | około 20 tygodni historii, aktywny plan „Góra / Dół — moja wersja” |
| `marek.w@przyklad.pl` | aktywny „FBW dla początkujących”, 3 tygodnie historii |
| `julia.k@przyklad.pl` | kilka treningów bez planu |
| `nowy@przyklad.pl` | puste konto |
| `t.lewandowski@przyklad.pl` | zablokowane |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail |

## Co pokazać

1. Logowanie jako `ola.nowak@przyklad.pl` → Trening → „Rozpocznij: …”.
2. Wpisz ciężar i powtórzenia, odhacz serię (startuje timer przerwy), dodaj rozgrzewkę i notatkę. Odśwież stronę: stan zostaje.
3. DevTools → Network → Offline. Odhacz kolejne serie i zakończ trening. Przywróć sieć: wskaźnik pokazuje „Zsynchronizowano”.
4. Podsumowanie z rekordami i propozycją progresji.
