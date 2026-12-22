# Architektura SERIA

## Przegląd

SERIA to **modularny monolit**: jedna aplikacja Next.js (App Router) zawiera interfejs PWA i API JSON. Dane trzyma PostgreSQL przez Prisma. Ten wybór upraszcza wdrożenie (jeden proces, jedna baza) i pozwala współdzielić walidację i metryki między serwerem a przeglądarką.

```
Przeglądarka / PWA                                   Serwer (Node.js, Next.js)
┌───────────────────────────────┐                    ┌──────────────────────────────────┐
│ React 19 + TanStack Query     │  fetch + cookie    │ Route Handlers  /api/*            │
│ RHF + Zod (wspólne schematy)  │ ─────────────────► │  api.public / user / admin        │
│ Dexie (IndexedDB per konto)   │  X-Seria: 1        │  (sesja, rola, CSRF, Zod)         │
│  ├ pakiet offline             │                    │        │                          │
│  ├ treningi lokalne           │  POST /api/sync    │ src/server/* (logika domenowa)    │
│  └ outbox mutacji             │ ─────────────────► │  workouts, plans, records, stats… │
│ Service worker (sw.js)        │                    │        │ Prisma (transakcje)       │
│  └ cache powłoki i zasobów    │                    │ PostgreSQL 16 (CHECK, UNIQUE,     │
└───────────────────────────────┘                    │  wyzwalacze spójności)            │
                                                     └──────────────────────────────────┘
```

## Struktura repozytorium

| Ścieżka | Zawartość |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/` | Model danych i wersjonowane migracje SQL (w tym CHECK, częściowe UNIQUE, wyzwalacze). |
| `prisma/seed.ts` | Idempotentny seed demo (słowniki, 27 ćwiczeń, 6 szablonów, konta fikcyjne, 12+ tygodni historii). |
| `src/app/(auth)` | Logowanie, rejestracja, weryfikacja, reset hasła. |
| `src/app/(app)` | Ekrany po zalogowaniu: pulpit, ćwiczenia, gotowe plany, moje plany, trening, historia, postępy, ustawienia, admin. |
| `src/app/api` | Route Handlers (cienka warstwa: autoryzacja, walidacja, wywołanie `src/server`). |
| `src/server` | Logika domenowa i dostęp do bazy. Nie jest importowana przez kod przeglądarki. |
| `src/lib/metrics.ts` | **Jedyna** implementacja metryk (objętość, e1RM, rekordy, najlepsza seria, progresja). |
| `src/lib/validation.ts` | Schematy Zod używane przez formularze i API. |
| `src/lib/offline` | IndexedDB (Dexie) i silnik synchronizacji. |
| `src/features/*` | Komponenty funkcji (trening, plany, historia, postępy, admin). |
| `src/components/ui` | System UI z makiety (przyciski, karty, pola, chipy, modale, ikony). |
| `public/sw.js`, `public/manifest.webmanifest`, `public/icons` | PWA. |
| `tests/unit`, `tests/integration`, `tests/e2e` | Vitest i Playwright. |

## Kluczowe decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Sesja w ciasteczku HttpOnly, token w bazie jako SHA-256 | Brak tokenów dostępnych dla JS (XSS), natychmiastowe unieważnienie (wylogowanie, blokada, zmiana hasła). Rotacja tokenu przy aktywnym użyciu. |
| CSRF: SameSite=Lax + nagłówek `X-Seria` + kontrola `Origin` | Nagłówek niestandardowy wymusza preflight CORS, więc formularz z obcej domeny nie wykona mutacji. |
| Strony HTML statyczne, dane tylko z API | HTML nie zawiera danych użytkownika, więc service worker może go bezpiecznie buforować. Ochrona danych jest w API, a nie w routingu stron. |
| ID encji treningu generowane przez klienta (UUID) | Trening, ćwiczenia i serie można tworzyć offline. Serwer sprawdza własność i unikalność. |
| Migawka celów w `cwiczenia_treningu` | Zmiany planu po starcie nie zmieniają trwającej sesji ani historii. |
| Niezmienniki w bazie, nie tylko w kodzie | Częściowe UNIQUE (1 trening w toku, 1 aktywna realizacja), CHECK zakresów, wyzwalacze spójności właściciela. Chronią przed wyścigami i błędami aplikacji. |
| Rekordy jako zdarzenia, przeliczane deterministycznie | Korekta lub usunięcie treningu odtwarza historię PR bez duplikatów (`recomputeRecords`). |
| Limiter w pamięci procesu | Wystarcza dla jednej instancji. Przy skalowaniu poziomym liczniki trzeba przenieść do PostgreSQL lub Redis. |

## Proces treningowy

1. **Start** (`StartScreen`): następny dzień aktywnej realizacji, inny dzień albo trening dowolny. Cele liczone lokalnie z pakietu offline: periodyzacja tygodnia → indywidualna progresja realizacji → %1RM (z rekordu 1RM, a bez niego z e1RM z oznaczeniem „szacunek”, zaokrąglone do kroku 2,5 kg lub 2 kg dla pary hantli) → ciężar z planu. Jeśli brak podstawy %1RM, użytkownik dostaje prośbę o ciężar ręczny zamiast 0.
2. **W toku** (`WorkoutScreen`): każda zmiana to zapis w IndexedDB i wpis w outbox w jednej transakcji Dexie, potem wysyłka. Zegar liczy od `rozpoczeto`. Timer przerwy liczy od bezwzględnego czasu końca, więc jest poprawny po uśpieniu telefonu.
3. **Zakończenie**: potwierdzenie „zapisz tylko wykonane”, tymczasowe podsumowanie offline, ostateczne podsumowanie z serwera (`trening.zakoncz` w jednej transakcji: zaliczenie dnia, przejście tygodnia, progresja raz, rekordy).
4. **Przerwij** zostawia wykonane serie w historii ze statusem `przerwany` (nie zalicza dnia, celu ani PR). **Minimalizuj** zostawia trening `w_toku`.

### Progresja liniowa

Gdy plan ma `krok_progresji_kg` i ćwiczenie ma cel w kg (nie %1RM), po ukończeniu treningu sprawdzamy, czy wykonano wszystkie planowane serie robocze z co najmniej docelowymi powtórzeniami i ciężarem (`meetsProgressionGoal`). Jeśli tak, `cele_realizacji` dostaje ciężar + krok. Dla pary hantli krok jest zaokrąglany do 2 kg łącznie (2 × 1 kg). Znacznik `treningi.progresja_zastosowana` gwarantuje maksymalnie jedno zastosowanie. Użytkownik może propozycję odrzucić lub ręcznie zmienić cel. RPE ma charakter informacyjny.

## PWA i tryb offline

### Service worker (`public/sw.js`)

- Wersjonowane cache: `seria-v1-static` (zasoby `/_next/static`, ikony, fonty: cache-first) i `seria-v1-pages` (HTML stron: network-first z kopią).
- Po zalogowaniu aplikacja wysyła `warm`: SW pobiera HTML wszystkich tras aplikacji i zasoby, do których się odwołują.
- `/api/*` **nigdy** nie jest buforowane przez SW.
- Fallback offline: `/` → `/pulpit`, szczegóły ćwiczenia → katalog z parametrem, inne → `/offline`.
- Aktualizacja: nowy SW czeka. Aplikacja pokazuje baner „Dostępna nowa wersja”, a przeładowanie następuje dopiero po kliknięciu, więc aktywny trening (w IndexedDB) nie jest przerywany.

### IndexedDB (`src/lib/offline/db.ts`)

- Osobna baza na konto: `seria_<userId>`. Dane różnych kont się nie mieszają.
- Wersjonowany schemat Dexie: `kv` (pakiet offline, zapisane zapytania), `workouts` (aktywny, odłożony, archiwum), `outbox` (kolejka mutacji).
- Brak haseł i tokenów. IndexedDB **nie jest szyfrowana** przez przeglądarkę.
- Cache TanStack Query jest utrwalany per konto, bez kluczy administracyjnych.

### Synchronizacja (`src/lib/offline/sync.ts`, `POST /api/sync`)

- Każda mutacja ma `client_mutation_id` (UUID), `czas`, `baza_wersja` i ID encji wygenerowane przez klienta.
- Kolejne zmiany tej samej serii lub notatki są scalane w outbox przed wysłaniem.
- Wysyłka w kolejności `seq`, paczki ≤ 50. Wpis znika z outbox dopiero po `zastosowano` lub `duplikat`.
- Wyzwalacze: zdarzenie `online`, start aplikacji, `focus` i `visibilitychange`, przycisk „Synchronizuj teraz”, każda lokalna zmiana. Ponowienia z wykładniczym backoffem. Background Sync nie jest wymagany.
- Wygaśnięcie sesji (401): lokalny trening zostaje, aplikacja prosi o ponowne zalogowanie **tego samego** konta.
- Konflikt drugiego urządzenia (`aktywny_trening_istnieje`): lokalna sesja jest „odłożona”, nic nie jest kasowane. Użytkownik wybiera: wznowić trening serwera, zapisać lokalną sesję osobno po zakończeniu tamtego albo świadomie ją odrzucić. Brak last-write-wins dla wykonanych serii.
- Status w UI: „Zapisano lokalnie”, „Oczekuje na synchronizację”, „Zsynchronizowano”, „Błąd”.

### Wylogowanie

Jeśli outbox nie jest pusty, aplikacja ostrzega i proponuje synchronizację, powrót albo świadome usunięcie danych lokalnych. Przed wylogowaniem aplikacja próbuje zsynchronizować outbox. Po wylogowaniu sesja jest unieważniana na serwerze, a w przeglądarce usuwana jest baza IndexedDB konta (pakiet offline, treningi, outbox, utrwalony cache zapytań) i czyszczony cache TanStack Query. Cache stron w service workerze nie zawiera danych użytkownika, więc zostaje.

### Ograniczenia platform

- `beforeinstallprompt` działa w Chrome i Edge (Android, desktop). Na iOS instalacja jest ręczna (Safari → Udostępnij → Do ekranu początkowego), z instrukcją w Ustawieniach.
- iOS i Safari mogą usunąć dane witryny po okresie nieużywania, dlatego synchronizacja startuje natychmiast po odzyskaniu sieci.
- Sygnał końca przerwy działa przy otwartej aplikacji. Nie obiecujemy alarmu przy zamkniętej PWA.
- Pierwsze logowanie wymaga sieci. Zmiany planów, administracja, rejestracja i reset hasła wymagają połączenia.

## Bezpieczeństwo

| Obszar | Rozwiązanie |
|---|---|
| Hasła | Argon2id (`@node-rs/argon2`), długość 8–128 znaków. Hash nigdy nie wychodzi z serwera. |
| Tokeny jednorazowe | Losowe 32 B, w bazie SHA-256, jednorazowe (atomowe `updateMany … uzyto: null`), z terminem ważności. Nowy token unieważnia poprzedni. |
| Enumeracja kont | Rejestracja, reset i ponowna weryfikacja dają tę samą odpowiedź niezależnie od istnienia e-maila. |
| IDOR | Każdy odczyt i zapis sprawdza właściciela, także dla zasobów zagnieżdżonych. Cudzy zasób zwraca 404. Wyzwalacze w bazie pilnują spójności właściciela. |
| Role | Rola i status są czytane z bazy przy każdym żądaniu. Ostatniego aktywnego admina nie można zdegradować, zablokować ani usunąć (blokada wierszy `FOR UPDATE`). |
| Nagłówki | CSP (produkcja), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`. API z `no-store`. |
| CSV | Komórki zaczynające się od `= + - @` są poprzedzane apostrofem (ochrona przed formułami). |
| Media | Tylko `https://` hostów publicznych. Serwer nie pobiera adresów (brak SSRF). Obraz ładowany z `referrerpolicy=no-referrer`. |
| Audyt | Wpis w tej samej transakcji co zmiana. Klucze z sekretami są maskowane. Administrator nie ma API do cudzych notatek i pomiarów. |
| Seed | Tylko fikcyjne dane. Blokada w produkcji bez `SEED_ALLOW=1`. Hasło demo pochodzi z `.env`. |

## Wdrożenie

- Obraz Docker (`Dockerfile`): build `next build` w trybie standalone, uruchomienie jako nieuprzywilejowany użytkownik, `HEALTHCHECK` na `/api/health`.
- `docker-compose.yml`: PostgreSQL 16, Mailpit, jednorazowy kontener migracji i seeda, aplikacja.
- Produkcja wymaga HTTPS (service worker i ciasteczka `Secure`). Instrukcja w README.
