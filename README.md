# SERIA – etap 4 z 6: Historia, postępy i pulpit

> **Rekonstrukcja.** Rzeczywista historia commitów nie zawiera kolejnych, samodzielnie działających wersji (kod powstał warstwami w krótkim czasie). Ten etap odtworzono z wersji końcowej: zawiera dokładnie ten sam kod, z którego usunięto funkcje dodawane w późniejszych etapach. Opis całego podziału: `ETAPY.md`.

## Opis

Zebrane treningi zamieniają się w informację. Dochodzi historia z kalendarzem, edycją i eksportem, ekran postępów z wykresami i pomiarami ciała oraz pełny pulpit ze statystykami tygodnia.

## Dodane w tym etapie

- Historia: lista z filtrami i stronicowaniem, kalendarz tygodnia, szczegóły treningu.
- Edycja i usuwanie zapisanego treningu (rekordy przeliczają się ponownie), „Powtórz trening”.
- Eksport historii do CSV.
- Postępy (Recharts): wykres e1RM wybranego ćwiczenia w zakresie czasu, rekordy, serie na partię mięśniową.
- Pomiary ciała: dodawanie, lista, wykres masy ciała.
- Pełny pulpit: objętość tygodniowa, cel tygodnia, ostatnie rekordy, wykres.
- Linki „Wykres” i „Historia” na karcie ćwiczenia, „Zobacz w historii” w podsumowaniu treningu.
- Seed: pomiary ciała Oli.

Jeszcze nie ma: ustawień konta, propozycji ćwiczeń, panelu administratora i trybu PWA. Następny etap: Etap 5 – Konto i administracja.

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
npm run db:migrate    # tworzy bazę seria_etap_04 i tabele
npm run db:seed       # dane demonstracyjne (można uruchamiać wielokrotnie)
npm run dev           # http://localhost:3000
```

Wersja produkcyjna: `npm run build && npm start`.

Każdy etap ma własną bazę (`seria_etap_04`), więc etapy nie nadpisują sobie danych ani bazy oryginalnego projektu. Aby uruchomić kilka etapów naraz, zmień port, np. `npx next dev -p 3001`, i ustaw ten sam port w `APP_URL` w `.env` (serwer sprawdza nagłówek `Origin`).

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
| `ola.nowak@przyklad.pl` | około 20 tygodni historii, aktywny plan, pomiary ciała |
| `marek.w@przyklad.pl` | aktywny „FBW dla początkujących”, 3 tygodnie historii |
| `julia.k@przyklad.pl` | kilka treningów bez planu |
| `nowy@przyklad.pl` | puste konto (puste stany historii i postępów) |
| `t.lewandowski@przyklad.pl` | zablokowane |
| `n.zielinska@przyklad.pl` | niepotwierdzony e-mail |

## Co pokazać

1. Logowanie jako `ola.nowak@przyklad.pl` → pulpit ze statystykami tygodnia.
2. Historia → kalendarz, szczegóły treningu, edycja, „Eksport CSV”.
3. Postępy → wybierz ćwiczenie i zakres (12 tyg.): wykres e1RM, rekordy, serie na partię, masa ciała.
4. Dodaj pomiar ciała.
