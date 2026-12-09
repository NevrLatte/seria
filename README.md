# SERIA – etap 2 z 6: Plany treningowe

> **Rekonstrukcja.** Rzeczywista historia commitów nie zawiera kolejnych, samodzielnie działających wersji (kod powstał warstwami w krótkim czasie). Ten etap odtworzono z wersji końcowej: zawiera dokładnie ten sam kod, z którego usunięto funkcje dodawane w późniejszych etapach. Opis całego podziału: `ETAPY.md`.

## Opis

Aplikacja dostaje pierwszą funkcję treningową: plany. Użytkownik przegląda gotowe plany, kopiuje je do siebie albo układa własny plan w edytorze z progresją i periodyzacją, a potem aktywuje jeden plan. Pulpit pokazuje, co jest dziś do zrobienia według planu.

## Dodane w tym etapie

- Gotowe plany (szablony): lista, podgląd tygodnia, kopiowanie do siebie, „Dostosuj przed dodaniem”.
- Moje plany: lista ze statusami (szkic, opublikowany, zarchiwizowany) i oznaczeniem aktywnego planu, szczegóły, archiwizacja, usuwanie, eksport do pliku JSON.
- Edytor planu: dni, ćwiczenia, serie i zakresy powtórzeń, zmiana kolejności, nadpisania dla wybranych tygodni, ciężar jako %1RM, reguły progresji, zapis szkicu i publikacja.
- Aktywacja planu (jeden aktywny plan na raz) i realizacja planu: który dzień jest następny.
- „Dodaj do planu” na karcie ćwiczenia.
- Pulpit: karta „Dzisiaj wg planu” i skróty do planów.
- Seed: 5 gotowych planów, plany Oli („Góra / Dół — moja wersja” aktywny, „PPL — zima” szkic, „Wyjazd — hantle”) i aktywny plan FBW Marka.

Jeszcze nie ma: rejestrowania treningów, historii, postępów, ustawień konta, panelu administratora i trybu PWA. Następny etap: Etap 3 – Trening offline-first.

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
npm run db:migrate    # tworzy bazę seria_etap_02 i tabele
npm run db:seed       # dane demonstracyjne (można uruchamiać wielokrotnie)
npm run dev           # http://localhost:3000
```

Wersja produkcyjna: `npm run build && npm start`.

Każdy etap ma własną bazę (`seria_etap_02`), więc etapy nie nadpisują sobie danych ani bazy oryginalnego projektu. Aby uruchomić kilka etapów naraz, zmień port, np. `npx next dev -p 3001`, i ustaw ten sam port w `APP_URL` w `.env` (serwer sprawdza nagłówek `Origin`).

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
| `ola.nowak@przyklad.pl` | aktywny plan „Góra / Dół — moja wersja”, plany w różnych stanach |
| `marek.w@przyklad.pl` | aktywny „FBW dla początkujących” |
| `julia.k@przyklad.pl` | zwykły użytkownik bez planów |
| `nowy@przyklad.pl` | puste konto (puste stany ekranów) |
| `t.lewandowski@przyklad.pl` | zablokowane |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail |

## Co pokazać

1. Logowanie jako `ola.nowak@przyklad.pl` → pulpit z planem na dziś.
2. Gotowe plany → „Push / Pull / Legs” → podgląd tygodnia → „Dostosuj przed dodaniem”, zmiana ćwiczenia, zapis.
3. Moje plany → „Nowy plan”: dzień, ćwiczenia, serie, progresja, nadpisanie tygodnia → publikacja → aktywacja.
4. Karta ćwiczenia → „Dodaj do planu”.
5. Eksport planu do JSON.
