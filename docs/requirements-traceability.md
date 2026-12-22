# Macierz zgodności wymagań

Numeracja sekcji odpowiada specyfikacji („MASTER PROMPT – SERIA”). Status: **✓** zrealizowane, **◐** zrealizowane częściowo lub z ograniczeniem (opisanym w uwagach), **—** poza zakresem.

Weryfikacja: **U** test jednostkowy (`tests/unit`), **I** test integracyjny na osobnej bazie (`tests/integration`), **E** test E2E Playwright (`tests/e2e`), **R** sprawdzenie ręczne w przeglądarce (zrzuty 1280 px i 390 px), **D** test w Dockerze, **K** zaimplementowane i przejrzane w kodzie, bez dedykowanego testu.

## 3. UI/UX – ekrany z PDF

| # | Ekran | Implementacja | Status | Weryfikacja |
|---|---|---|---|---|
| 1–2 | Ikony, komponenty | `src/components/ui` (ikony SVG, Button, Chip, FilterPill, StatCard, Input, Select, Modal, sidebar, tab bar) | ✓ | R |
| 3, 12 | Logowanie desktop i mobile | `src/app/(auth)/logowanie` | ✓ | E, R |
| 4, 13 | Pulpit | `src/app/(app)/pulpit` | ✓ | E, R |
| 5, 15 | Baza ćwiczeń | `src/app/(app)/cwiczenia` (lista, filtry, panel szczegółów, widok mobilny) | ✓ | E, R |
| 6 | Gotowe plany i podgląd | `src/app/(app)/gotowe-plany` | ✓ | E, R |
| 7 | Moje plany i edytor | `src/app/(app)/moje-plany`, `src/features/plans` (editor, editor-model, exercise-row, weeks-table) | ✓ | E, I, R |
| 8, 14 | Trening w toku | `src/app/(app)/trening`, `src/features/workout` | ✓ | E (desktop, mobile, offline), R |
| 9, 16 | Historia | `src/app/(app)/historia` | ✓ | E, R |
| 10, 17 | Postępy | `src/app/(app)/postepy`, `src/server/stats/progress.ts` | ✓ | E (pusty stan), R |
| 11 | Panel administratora | `src/app/(app)/admin` + brakujące zakładki (ćwiczenia, plany, dziennik) | ✓ | E, R |
| — | Ekrany spoza PDF | Rejestracja, weryfikacja, reset hasła, ustawienia, propozycja ćwiczenia, szczegóły treningu, edytor szablonu, offline | ✓ | E, R |

## 4. Model danych

| Wymaganie | Implementacja | Status | Weryfikacja |
|---|---|---|---|
| Rzeczywista baza PostgreSQL z tabelami z ERD | `prisma/schema.prisma` (16 tabel ERD + 3 uzasadnione), migracje SQL | ✓ | I, D |
| FK, CHECK, UNIQUE, enumy | `20261201000100_constraints/migration.sql` | ✓ | I („Integralność bazy”) |
| Jedna aktywna realizacja i jeden trening w toku (także przy wyścigu) | Częściowe indeksy UNIQUE + obsługa P2002 | ✓ | I (równoczesne żądania) |
| Migawki celów treningu | `cwiczenia_treningu.cel_*` | ✓ | I |
| Opis zmian schematu | `docs/data-dictionary.md`, `docs/erd.mmd` | ✓ | — |

## 5. Konta, autoryzacja, ustawienia

| Wymaganie | Implementacja | Status | Weryfikacja |
|---|---|---|---|
| Jeden formularz logowania dla ról, rola po stronie serwera | `/api/auth/login`, `api.admin` | ✓ | E |
| Rejestracja bez możliwości nadania admina | `registerSchema` (strict), rola na sztywno | ✓ | E |
| Weryfikacja e-mail, reset hasła tokenem jednorazowym z terminem | `src/server/auth.ts`, Mailpit | ✓ | E (Mailpit), I |
| „Zapamiętaj mnie”, wylogowanie z unieważnieniem sesji | Sesja 12 h / 30 dni, `uzyto` | ✓ | E |
| HttpOnly, Secure (HTTPS), SameSite, CSRF, rotacja | `src/server/auth.ts`, `src/server/http.ts` | ✓ | E (ciasteczko, CSRF) |
| Rate limit logowania, rejestracji, resetu, synchronizacji | `src/server/rate-limit.ts` | ✓ | I |
| Brak enumeracji e-maili | register / forgot / resend | ✓ | E |
| Brak tokenów w localStorage i IndexedDB | — | ✓ | E |
| Blokada: natychmiastowe odcięcie zapisów i sesji | `getSession` sprawdza status, `revokeAllSessions` | ✓ | E, I |
| Ustawienia: nazwa, hasło, cel tygodniowy, strefa, instalacja i offline, wylogowanie | `src/app/(app)/ustawienia` | ✓ | E (cel tygodniowy), R |
| Eksport i usunięcie konta | `/api/profile/export`, `DELETE /api/profile` | ✓ | K |

## 6. Pulpit

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Powitanie, „Dzisiaj wg planu” (następny dzień, cele, czas, Start / Edytuj / Wznów / Wybierz plan / Trening dowolny) | ✓ | E, R |
| Treningi w miesiącu z porównaniem, objętość 7 dni (kg/t), cel tygodnia pn–nd, rekordy 30 dni zgrupowane po serii | ✓ | R, U (formatowanie, granice tygodnia) |
| Wykres objętości 8 tygodni, ostatnie treningi i rekordy z odsyłaczami do filtrów | ✓ | R |

## 7. Biblioteka ćwiczeń

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Tylko opublikowane, licznik, wyszukiwanie bez wielkości liter i polskich znaków, filtry w URL | ✓ | E |
| Szczegóły: sprzęt, poziom, mięśnie, technika, media https lub placeholder, własny rekord, Wykres, Historia, Dodaj do planu | ✓ | R |
| Dodaj do planu (plan, dzień, cel) lub do bieżącego treningu | ✓ | R |
| Propozycja ćwiczenia (status `oczekuje`, duplikaty, odrzucenie z powodem widocznym dla autora) | ✓ | E, R |

## 8. Plany, progresja, periodyzacja

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| 6 szablonów systemowych z pełnymi dniami i celami | ✓ | I (seed) |
| Filtr celu, podgląd tygodnia, „Dodaj do moich planów” (atomowa kopia z `plan_zrodlowy_id`), „Dostosuj przed dodaniem” | ✓ | E, I |
| Szablonu nie edytuje zwykłe konto | ✓ | I |
| Moje plany: statusy z realizacji, tydzień, źródło | ✓ | R |
| Edytor: dni, ćwiczenia, kolejność (przyciski ↑/↓ zamiast drag & drop), cele zależne od typu pomiaru, %1RM, przerwy, eksport JSON, archiwizacja, konflikt wersji | ✓ | I (wersja), R |
| Aktywacja z walidacją i potwierdzeniem zastąpienia, wcześniejsze zakończenie, jedna aktywna realizacja | ✓ | I, E |
| Tydzień = ukończony cykl dni, zaliczenie dnia raz, przejście tygodnia, zakończenie realizacji | ✓ | I |
| Korekta postępu / pominięcie dnia | ◐ | Zgodnie ze specyfikacją pierwsza wersja daje świadomy wybór innego dnia zamiast osobnej korekty. |
| Progresja liniowa: tylko po wykonaniu wszystkich serii roboczych, maksymalnie raz, możliwość odrzucenia lub zmiany | ✓ | U, I |
| %1RM z 1RM lub e1RM („szacunek”), zaokrąglenie do kroku, brak rekordu → cel ręczny | ✓ | U |
| Periodyzacja tygodniowa | ✓ | U |

## 9. Trening

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Start z pulpitu, dnia planu, przycisku mobilnego; trening dowolny; wznowienie zamiast duplikatu | ✓ | E, I |
| Zegar od `rozpoczeto`, objętość, licznik serii roboczych, poprzednie wyniki | ✓ | E, R |
| Seria: typ, poprzedni wynik, kg / powtórzenia / czas, RPE, OK; dodawanie i usuwanie serii, rozgrzewki | ✓ | E |
| Trwałość po odświeżeniu i zamknięciu (IndexedDB) | ✓ | E (offline z przeładowaniem) |
| Timer przerwy od bezwzględnego końca, −15 s / +15 s / Pomiń | ✓ | E (mobile), R |
| Notatki, ćwiczenia czasowe | ✓ | R |
| Zakończenie: „zapisz tylko wykonane”, min. 1 seria, transakcja (dzień, progresja, PR), podsumowanie, tryb offline z podsumowaniem tymczasowym | ✓ | E, I |
| Przerwij / Minimalizuj | ✓ | K |

## 10. Historia

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Kalendarz miesiąca (desktop), tydzień + „Kalendarz” (mobile), filtr dnia, planu (z „dowolne”), statusu, paginacja | ✓ | E, R |
| Szczegóły z grupowaniem serii („4 × 5 · 92,5 kg”) | ✓ | U, R |
| Powtórz trening (nowa sesja, bez wykonanych serii, blokada przy trwającej) | ✓ | K |
| Edycja z walidacją, przeliczeniem PR, audytem, bez cofania tygodni; usunięcie z potwierdzeniem | ✓ | I, R |
| Eksport CSV (UTF-8 + BOM, `;`, polskie nagłówki, wiersz na serię, ochrona przed formułami, tylko własne) | ✓ | E, I |

## 11. Postępy i metryki

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Jedna warstwa metryk (`src/lib/metrics.ts`) | ✓ | U |
| Objętość z rozgrzewkami, para hantli jako ciężar łączny, 1 t = 1000 kg | ✓ | U |
| 1RM i e1RM (Epley, 1–10 powtórzeń), najlepsza seria z deterministycznymi remisami | ✓ | U |
| Rekordy: tylko ściśle większe, replay bez duplikatów, przeliczenie po edycji | ✓ | U, I |
| Serie na partię wg grupy dominującej | ✓ | R |
| Zakresy 4t / 12t / 6m / 1r, wybór ćwiczenia, brak zer dla tygodni bez treningu | ✓ | R |
| Pomiary ciała: dodawanie, edycja, usuwanie, wykres | ✓ | R |
| Granice tygodnia przy zmianie czasu | ✓ | U |

## 12. Administrator

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Karty statystyk z realnych danych | ✓ | E, R |
| Użytkownicy: wyszukiwanie, filtry, paginacja, dodanie, edycja, blokada i odblokowanie, ochrona ostatniego admina | ✓ | E, I |
| Ćwiczenia: edycja, tworzenie, publikacja i ukrycie, kolejka propozycji (Akceptuj / Odrzuć z powodem) | ✓ | E |
| Szablony: edytor, szkice, publikacja, archiwizacja; kopie użytkowników niezależne | ✓ | I, R |
| Dziennik zdarzeń w transakcji, bez sekretów, tylko odczyt | ✓ | E, I |
| Endpointy wymagają roli admin i aktywnego konta | ✓ | E (403 dla zwykłego konta) |
| Brak dostępu admina do prywatnych notatek i pomiarów | ✓ | — (brak takich endpointów) |

## 13. PWA i offline

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Manifest (SERIA, standalone, ikony 192 / 512 / maskable / apple-touch) | ✓ | R |
| Przycisk instalacji (`beforeinstallprompt`) i instrukcja iOS | ✓ | R (Chromium) |
| Wersjonowany SW, bez buforowania API, aktualizacja bez utraty treningu | ✓ | E |
| IndexedDB per konto, pakiet offline, outbox | ✓ | E |
| Start i zakończenie treningu offline, przeładowanie, synchronizacja po powrocie sieci bez duplikatów | ✓ | E (Chromium, `setOffline`) |
| `client_mutation_id`, deduplikacja, utrata odpowiedzi | ✓ | I |
| Wygaśnięcie sesji z zachowaniem lokalnego treningu | ✓ | K |
| Konflikt drugiego urządzenia bez automatycznego kasowania | ◐ | Serwer: I. Ekran rozwiązywania konfliktu: K. Brak automatycznego testu E2E dwóch urządzeń. |
| Ostrzeżenie przy wylogowaniu z niewysłanymi zmianami, czyszczenie danych lokalnych | ✓ | K (wylogowanie bez zaległości: E) |
| Background Sync | — | Opcjonalny. Synchronizacja działa przez `online`, `focus`, `visibilitychange`, start i przycisk. |
| Testy na fizycznych urządzeniach Android i iOS | ◐ | Nie przeprowadzono (brak urządzeń w środowisku). Lista kroków w `docs/qa-report.md`. |

## 14. Backend i bezpieczeństwo

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Spójne API JSON z dokumentacją | ✓ | `docs/api.md` |
| Własność zasobów (także dzieci), brak `userId` z body, test IDOR | ✓ | E, I |
| Walidacja Zod, błędy po polsku, bez stack trace i SQL, parametryzowane zapytania | ✓ | I, E |
| Nagłówki bezpieczeństwa, CSP, brak SSRF (media tylko https bez pobierania) | ✓ | U (media), E |
| Sekrety w env, `.env.example` bez haseł produkcyjnych | ✓ | — |
| Eksport i usunięcie danych użytkownika | ✓ | K |

## 15. Dane startowe

| Wymaganie | Status | Weryfikacja |
|---|---|---|
| Idempotentny seed tylko dev/demo | ✓ | I (drugi seed bez zmian liczności), blokada w produkcji |
| Słowniki, 27 ćwiczeń (w tym 14 z makiety + RDL), 6 szablonów, szkic planu do admina, propozycje (T-bar, przysiad bułgarski, face pull) | ✓ | R |
| Konta fikcyjne: admin, zwykłe, zablokowane, niepotwierdzone, puste | ✓ | E |
| Konto demo: plany w różnych stanach, aktywny Góra / Dół, 12+ tygodni historii względem daty seeda, PR wyliczone | ✓ | R, D |

## 16–17. Testy, uruchomienie, dostarczone pliki

| Wymaganie | Status | Gdzie |
|---|---|---|
| Migracje na czystej bazie, seed, drugi seed | ✓ | `tests/reset-db.ts`, `tests/integration/integrity.test.ts`, Docker |
| Testy metryk z przykładów specyfikacji | ✓ | `tests/unit/metrics.test.ts` |
| Scenariusze E2E 1–8 | ◐ | 1, 2, 4, 5, 6 (bez fizycznej instalacji), 7, 8: automatycznie. 3 (edycja dni i kolejności w edytorze): integracyjnie + ręcznie. Szczegóły w `docs/qa-report.md`. |
| Scenariusze 9–10 (stany puste, wąski ekran, porównanie z PDF) | ✓ | R, E (brak przewijania w poziomie na 390 px) |
| docker-compose, Dockerfile, `.env.example`, README | ✓ | katalog główny |
| Dokumentacja | ✓ | `docs/` |
| Wdrożenie na zewnętrzny hosting | — | Nie wykonano (wymaga zgody i kont). Instrukcja w README. |
