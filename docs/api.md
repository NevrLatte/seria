# API SERIA

JSON API w Route Handlers Next.js (`src/app/api/**/route.ts`). Logika domenowa jest w `src/server/*`, walidacja (Zod) we wspólnym `src/lib/validation.ts`, a ten sam schemat sprawdza formularze w przeglądarce. Przeglądarka nigdy nie dostaje obiektów Prisma, tylko zserializowane DTO.

## Zasady wspólne

| Temat | Reguła |
|---|---|
| Uwierzytelnienie | Ciasteczko `seria_sesja` (HttpOnly, SameSite=Lax, `Secure` przy HTTPS). W bazie jest tylko skrót SHA-256 tokenu. Brak tokenów bearer i `localStorage`. |
| Autoryzacja | `api.public` / `api.user` / `api.admin` (`src/server/http.ts`). `user` wymaga ważnej sesji aktywnego konta. `admin` dodatkowo roli `admin`. Status i rola są czytane z bazy przy **każdym** żądaniu: sesja konta zablokowanego jest od razu unieważniana (401), więc żaden kolejny zapis nie przejdzie. |
| Własność | Tożsamość pochodzi wyłącznie z sesji. Pola `userId` w body nie istnieją. Każdy zasób (także dziecko: seria, ćwiczenie treningu, dzień planu) jest sprawdzany względem właściciela. Cudzy zasób zwraca **404**, żeby nie zdradzać jego istnienia. |
| CSRF | Każda mutacja (POST/PUT/PATCH/DELETE) wymaga nagłówka `X-Seria: 1` (wymusza preflight CORS) oraz zgodnego nagłówka `Origin`. W przeciwnym razie zwraca 403 `csrf`. |
| Walidacja | Body i query przez Zod (`.strict()` tam, gdzie przyjmujemy aktualizacje, więc nieznane pola są odrzucane). Komunikaty po polsku. |
| Buforowanie | `Cache-Control: private, no-store` dla `/api/*`. Service worker nigdy nie buforuje API. |
| Limity | Limiter okna stałego w pamięci procesu (tabela niżej). Przekroczenie zwraca **429** `limit_zapytan`. |
| Paginacja | `strona` (od 1). Odpowiedź zawiera `strona`, `stron` / `razem`. |

### Format błędu

```json
{ "error": { "code": "niepoprawne_dane", "message": "Popraw zaznaczone pola", "fields": { "email": "Podaj poprawny e-mail" }, "details": null } }
```

| HTTP | Kody `code` (przykłady) |
|---|---|
| 400 | `niepoprawne_dane`, `niekompletny`, `brak_serii` |
| 401 | `brak_sesji`, `bledne_dane` |
| 403 | `csrf`, `brak_uprawnien`, `zablokowane`, `niepotwierdzone` (logowanie) |
| 404 | `nie_znaleziono` |
| 409 | `konflikt_wersji`, `aktywna_realizacja`, `juz_aktywny`, `trening_w_toku`, `aktywny_trening_istnieje`, `trening_zakonczony`, `ostatni_admin`, `duplikat` |
| 429 | `limit_zapytan` |
| 500 | `blad_serwera` (bez stack trace i SQL) |

### Limity zapytań

| Klucz | Limit |
|---|---|
| logowanie (IP + e-mail) | 8 / 15 min |
| logowanie (IP) | 30 / 15 min |
| rejestracja (IP) | 5 / 15 min |
| reset hasła: prośba (IP / e-mail) | 5 / 3 na 15 min |
| reset hasła: ustawienie (IP) | 10 / 15 min |
| weryfikacja / ponowne wysłanie (IP) | 20 / 5 na 15 min |
| zmiana hasła (konto) | 5 / 15 min |
| synchronizacja (konto) | 240 / min |
| eksport CSV (konto) | 20 / min |
| propozycje ćwiczeń (konto) | 10 / h |
| tworzenie planów (konto) | 60 / h |

## Endpointy

Kolumna „Dostęp”: P = publiczny, U = zalogowany użytkownik, A = administrator.

### Uwierzytelnianie `/api/auth`

| Metoda i ścieżka | Dostęp | Body / query | Odpowiedź |
|---|---|---|---|
| POST `/auth/register` | P | `{ nazwa, email, haslo, haslo2 }` | `{ ok, message }`. Ta sama odpowiedź dla istniejącego e-maila (bez enumeracji; właściciel dostaje e-mail „konto już istnieje”). Nowe konto ma status `niepotwierdzone` i dostaje link weryfikacyjny (24 h). |
| POST `/auth/verify` | P | `{ token }` | `{ ok }` lub 400 dla nieważnego tokenu. Token jednorazowy. |
| POST `/auth/resend-verification` | P | `{ email }` | `{ ok }` (bez enumeracji). |
| POST `/auth/login` | P | `{ email, haslo, zapamietaj }` | `{ user }` i ciasteczko sesji. Ogólny komunikat 401 `bledne_dane` przy błędnym e-mailu lub haśle. Dopiero po poprawnym haśle konto zablokowane lub niepotwierdzone dostaje 403 z instrukcją naprawy. |
| POST `/auth/logout` | P | — | Unieważnia sesję w bazie i czyści ciasteczko. |
| GET `/auth/session` | U | — | `{ user }` (bez hashy i tokenów). Przedłuża i rotuje sesję. |
| POST `/auth/forgot-password` | P | `{ email }` | `{ ok }` (bez enumeracji). Link resetu ważny 1 h. Poprzednie tokeny tracą ważność. |
| POST `/auth/reset-password` | P | `{ token, haslo, haslo2 }` | `{ ok }`. Zmienia hasło i unieważnia wszystkie sesje. |

### Profil `/api/profile`

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/profile` | U | Dane profilu. |
| PATCH `/profile` | U | `{ nazwa_wyswietlana?, cel_tygodniowy?, strefa_czasowa?, przerwa_domyslna_s? }` (strict). |
| POST `/profile/password` | U | `{ obecne, haslo, haslo2 }`. Unieważnia pozostałe sesje. |
| GET `/profile/export` | U | Eksport wszystkich własnych danych (JSON do pobrania). |
| DELETE `/profile` | U | `{ haslo, potwierdzenie: "USUŃ" }`. Usuwa konto i dane kaskadowo. Ostatniego admina nie można usunąć. |

### Pulpit, słowniki, ćwiczenia

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/dashboard` | U | Treningi w miesiącu i porównanie z analogicznym okresem, objętość 7 dni, cel tygodnia, rekordy 30 dni, objętość 8 tygodni, ostatnie treningi i rekordy, aktywna realizacja i następny dzień. |
| GET `/dictionaries` | U | Sprzęt, grupy z mięśniami. |
| GET `/exercises?q&grupa&sprzet&poziom` | U | Katalog opublikowanych ćwiczeń. Wyszukiwanie bez wielkości liter i polskich znaków. |
| GET `/exercises/mine` | U | Własne propozycje ze statusem i powodem odrzucenia. |
| GET `/exercises/:id` | U | Szczegóły (id lub slug) z własnym rekordem. Propozycja jest widoczna tylko dla autora. |
| POST `/exercises` | U | Propozycja ćwiczenia (status `oczekuje`). Duplikat nazwy zwraca 409. |

### Plany

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/templates?cel` | U | Opublikowane szablony systemowe. |
| GET `/templates/:id` | U | Podgląd szablonu z dniami, ćwiczeniami i tygodniami. |
| GET `/plans` | U | Moje plany ze statusem wyliczonym z realizacji (aktywny, ukończony, aktualny tydzień). |
| POST `/plans` | U | Nowy plan (`planSchema`). |
| GET / PUT / DELETE `/plans/:id` | U | Odczyt, zapis z `wersja` (409 `konflikt_wersji`), usunięcie (plan z historią tylko archiwizacja). |
| POST `/plans/:id/copy` | U | `{ nazwa? }`. Atomowa kopia planu lub szablonu (dni, cele, tygodnie) z `plan_zrodlowy_id`. |
| POST `/plans/:id/archive` | U | `{ zarchiwizowany }`. |
| GET `/plans/:id/export` | U | Definicja planu jako plik JSON. |
| POST `/plans/:id/activate` | U | `{ zastap }`. 409 `aktywna_realizacja`, gdy inna jest aktywna i brak potwierdzenia. |
| POST `/plans/add-exercise` | U | Dodanie ćwiczenia do dnia własnego planu. |
| GET `/realizations/current` | U | Aktywna realizacja: tydzień, dni ze statusem zaliczenia, następny dzień, cele po periodyzacji, progresji i %1RM. |
| POST `/realizations/:id/end` | U | Zakończenie realizacji wcześniej (historia zostaje). |
| PUT `/realizations/target` | U | `{ realizacja_id, cwiczenie_planu_id, ciezar_kg }`. Ręczna korekta celu. |
| POST `/realizations/progression-reject` | U | `{ trening_id, cwiczenie_planu_id }`. Odrzucenie propozycji progresji (powrót do poprzedniego ciężaru). |

### Trening i synchronizacja

Zmiany trwającego treningu idą wyłącznie przez `/api/sync` (outbox offline). Odczyty przez `/api/workouts`.

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/workouts/active` | U | Trening `w_toku` lub `null`. |
| GET `/workouts/:id` | U | Trening z seriami, statystykami i rekordami. |
| GET `/workouts/:id/summary` | U | Podsumowanie ukończenia (nowe PR, progresja, zaliczenie dnia). |
| GET `/offline/package` | U | Pakiet offline: profil, aktywna realizacja z celami, biblioteka ćwiczeń, poprzednie wyniki, podstawy %1RM. |
| POST `/sync` | U | Protokół synchronizacji v1 (niżej). |

#### Protokół synchronizacji v1

Żądanie (maksymalnie 50 mutacji, w kolejności):

```json
{
  "mutacje": [
    { "client_mutation_id": "uuid", "typ": "seria.zmien", "czas": "2026-11-30T18:02:11.000+01:00", "baza_wersja": 3,
      "dane": { "id": "uuid-serii", "ciezar_kg": 92.5, "powtorzenia": 5, "wykonano": "2026-11-30T18:02:10.000+01:00" } }
  ]
}
```

Nagłówek opcjonalny `X-Seria-Urzadzenie` to losowy identyfikator instalacji, zapisywany do wykrywania konfliktów.

Typy mutacji: `trening.start` (z ćwiczeniami, seriami i migawkami celów), `trening.aktualizuj`, `trening.zakoncz`, `trening.przerwij`, `trening.anuluj`, `cwiczenie.dodaj`, `cwiczenie.usun`, `cwiczenie.kolejnosc`, `cwiczenie.notatka`, `seria.dodaj`, `seria.zmien`, `seria.usun`.

Odpowiedź:

```json
{ "wersja_protokolu": 1, "wyniki": [ { "client_mutation_id": "uuid", "status": "zastosowano", "wynik": { } } ] }
```

| status | Znaczenie dla klienta |
|---|---|
| `zastosowano` | Zapisano w transakcji razem z wpisem deduplikacji. Usuń z outbox. |
| `duplikat` | Ta mutacja była już zastosowana (np. utracona odpowiedź). Zwracany jest pierwotny wynik. Usuń z outbox. |
| `konflikt` | Np. `aktywny_trening_istnieje` (inny trening w toku na koncie) lub `trening_zakonczony`. Kolejka tego treningu jest wstrzymana do decyzji użytkownika. |
| `odrzucono` | Niepoprawne dane lub obcy zasób. Wpis oznaczony jako błąd i pokazany użytkownikowi. |

Gwarancje serwera:

- Każda mutacja jest osobną transakcją: zmiana i zapis w `mutacje_klienta` razem albo wcale.
- `trening.zakoncz` w jednej transakcji: usuwa nieodhaczone serie, ustawia status, zalicza dzień (raz na tydzień cyklu), przechodzi do kolejnego tygodnia lub kończy realizację, stosuje progresję (raz na trening) i przelicza rekordy.
- Ponowne `trening.zakoncz` dla ukończonego treningu zwraca to samo podsumowanie bez ponownej progresji.

### Historia

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/history?plan&od&do&dzien&status&strona` | U | Lista (od najnowszych, 20 na stronę). `plan` = UUID lub `dowolne`. `status` = `ukonczony` (domyślnie), `przerwany`, `wszystkie`. |
| GET `/history/calendar?miesiac=RRRR-MM` | U | Dni z treningami w miesiącu (strefa użytkownika). |
| GET `/history/plans` | U | Plany występujące w historii (do filtra). |
| PUT `/history/:id` | U | Korekta ukończonego treningu z `wersja` (409 `konflikt_wersji`). Przelicza rekordy i zapisuje audyt. Nie cofa zaliczonych tygodni. |
| DELETE `/history/:id` | U | Usunięcie z przeliczeniem rekordów i wpisem audytu. |
| GET `/history/export?…` | U | CSV (UTF-8 z BOM, separator `;`, przecinek dziesiętny, ochrona przed formułami), wiersz na wykonaną serię, tylko własne dane. |

### Postępy i pomiary

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/progress?zakres=4t|12t|6m|1r&cwiczenie` | U | e1RM tygodniowo (tylko tygodnie z danymi), zmiana, najlepsza seria, rekordy, serie na partię, masa ciała. |
| GET / POST `/measurements` | U | Lista i dodanie pomiaru (`{ data_pomiaru, masa_kg, tkanka_tluszczowa_proc }`). Jeden pomiar na dzień (409). |
| PUT / DELETE `/measurements/:id` | U | Edycja i usunięcie własnego pomiaru. |

### Administracja `/api/admin` (rola admin + aktywne konto)

| Metoda i ścieżka | Opis |
|---|---|
| GET `/admin/stats` | Konta (z przyrostem w tygodniu), aktywni 30 dni, ćwiczenia opublikowane i oczekujące, szablony i szkice. |
| GET `/admin/users?q&rola&status&strona` | Lista kont z datą rejestracji i ostatniego treningu (bez hashy). |
| POST `/admin/users` | Utworzenie konta (te same reguły hasła co rejestracja). |
| PATCH `/admin/users/:id` | Zmiana danych, roli, statusu (strict). 409 `ostatni_admin`. Blokada unieważnia sesje. |
| POST `/admin/users/:id/force-reset` | Losowe hasło i unieważnienie sesji (użytkownik używa „Nie pamiętasz hasła?”). |
| GET / POST `/admin/exercises?q&status&grupa&sprzet` | Wszystkie ćwiczenia, utworzenie ćwiczenia. |
| PUT `/admin/exercises/:id` | Edycja z walidacją. |
| POST `/admin/exercises/:id/status` | `{ status: opublikowane | ukryte }`. Ukrycie nie zmienia historii. |
| POST `/admin/exercises/:id/decision` | `{ decyzja: akceptuj }` lub `{ decyzja: odrzuc, powod }`. Zapisuje `zatwierdzil_id` i audyt. |
| GET / POST `/admin/templates` | Szablony systemowe, nowy szablon. |
| GET / PUT `/admin/templates/:id` | Edycja szablonu. Istniejące kopie użytkowników się nie zmieniają. |
| POST `/admin/templates/:id/archive` | Archiwizacja lub przywrócenie. |
| GET `/admin/audit?strona&akcja` | Dziennik zdarzeń (tylko odczyt). |

Panel administratora nie ma endpointów do odczytu cudzych notatek, pomiarów ani treningów.

### Inne

| Metoda i ścieżka | Dostęp | Opis |
|---|---|---|
| GET `/health` | P | `{ ok: true }` po `SELECT 1`. Używany przez Docker HEALTHCHECK. |
