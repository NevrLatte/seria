# Raport QA

Data: 1 grudnia 2026. Środowisko: kontener Linux x64, Node.js 22.23, npm 10.9, PostgreSQL 16.15, Chromium (Playwright), Docker 29.9 z Compose v5.7, Mailpit 1.27.

Wszystkie wyniki poniżej pochodzą z rzeczywistych uruchomień. Pozycje niezweryfikowane są opisane w ostatniej sekcji.

## Podsumowanie

| Kontrola | Komenda | Wynik |
|---|---|---|
| Typy TypeScript (strict) | `npm run typecheck` | ✓ bez błędów |
| Lint | `npm run lint` | ✓ bez błędów i ostrzeżeń |
| Testy jednostkowe | `npm run test:unit` | ✓ 28 / 28 (3 pliki) |
| Testy integracyjne (osobna baza `seria_test`) | `npm run test:integration` | ✓ 29 / 29 (3 pliki) |
| Build produkcyjny | `npm run build` | ✓ |
| Testy E2E (Chromium, desktop 1280 × 900 i mobile 390 × 844) | `npm run test:e2e` | ✓ 17 / 17 |
| Migracje na czystej bazie + seed + drugi seed | `tests/reset-db.ts`, test „seed jest idempotentny” | ✓ liczności bez zmian |
| Obraz Docker i pełny stos | `docker compose up` | ✓ migracje i seed w kontenerze, `/api/health` = `{"ok":true}`, status `healthy`, logowanie, pulpit z danymi, e-mail resetu w Mailpit. Obraz aplikacji 392 MB. |

## Testy jednostkowe (`tests/unit`)

- **metrics.test.ts (16)**:
  - Epley: 100 × (1 + 5/30) = 116,67 i 140 × 1 = 140.
  - e1RM tylko z wykonanych serii roboczych z 1–10 powtórzeniami.
  - Objętość: 100 kg × 8 = 800 kg, para 2 × 20 kg × 10 = 400 kg, rozgrzewka wliczona, serie nieodhaczone i na czas pominięte.
  - Liczniki serii, czas treningu nieujemny.
  - Kandydaci rekordów i chronologiczny replay (remis nie jest rekordem).
  - Najlepsza seria z deterministycznym remisem.
  - Cel tygodnia z periodyzacji, %1RM: 141 × 75% → 105 kg (krok 2,5), brak 1RM → cel ręczny.
  - Priorytet progresji, warunek wszystkich serii roboczych, kroki obciążenia.
- **format.test.ts (7)**: formatowanie polskie (przecinek, t / kg), „2 × X kg”, parsowanie, odmiana liczebników, opisy celów i wykonanych serii, początek tygodnia przy zmianie czasu (29.03.2026), klucz dnia w strefie.
- **validation.test.ts (5)**: rejestracja, pomiar (odrzuca nieznane pola), media tylko publiczne `https`, mutacje synchronizacji (RPE co 0,5), plan.

## Testy integracyjne (`tests/integration`, baza `TEST_DATABASE_URL`)

- **workouts.test.ts (13)**:
  - Synchronizacja: duplikat `client_mutation_id`, konflikt drugiego treningu, odrzucenie niepoprawnej mutacji bez zapisu.
  - IDOR: zmiana cudzej serii, odczyt cudzego treningu, przejęcie cudzego ID.
  - Zmiana po zakończeniu treningu.
  - Progresja 60 → 62,5 kg tylko raz (także przy powtórzonym „zakończ”), brak progresji przy niepełnych seriach lub bez kroku.
  - Zaliczenie dnia raz w tygodniu, przejście tygodnia, ukończenie planu.
  - Jedna aktywna realizacja z potwierdzeniem zastąpienia, aktywacja cudzego planu (404).
  - Korekta historii: `konflikt_wersji`, IDOR, przeliczenie e1RM, audyt.
  - CSV: tylko własne wykonane serie, przecinek dziesiętny, ochrona przed formułami.
- **integrity.test.ts (8)**:
  - Drugi seed bez duplikatów.
  - Równoczesne starty treningu i równoczesne aktywacje (dokładnie jeden sukces).
  - Częściowe UNIQUE z pominięciem logiki aplikacji.
  - CHECK (ujemny ciężar, RPE 7,3) i wyzwalacz właściciela realizacji.
  - Niezależność kopii szablonu, zakaz edycji szablonu przez zwykłe konto, niezmienność migawki przy zmianie planu.
- **admin-auth.test.ts (8)**:
  - Argon2id.
  - Tokeny jednorazowe (tylko skrót w bazie, jednorazowość, unieważnienie starszego, wygasanie).
  - Limiter 429.
  - Ochrona ostatniego admina.
  - Blokada unieważnia sesje i trafia do audytu.
  - Wymuszony reset bez hasha w audycie, maskowanie sekretów w audycie.

## Testy E2E (`tests/e2e`, serwer produkcyjny na porcie 3100, baza testowa)

| Spec | Scenariusz specyfikacji | Co sprawdza |
|---|---|---|
| onboarding.spec | 1 | Rejestracja; niepotwierdzone konto nie loguje się; link z Mailpit; logowanie; zmiana celu tygodniowego (zapis w bazie); reset hasła z Mailpit; stare hasło odrzucone, nowe działa. |
| onboarding.spec | 8 | Rejestracja na istniejący e-mail daje tę samą odpowiedź; pole `rola` odrzucone (400). |
| onboarding.spec | 2 | Wyszukiwanie „WYCISKANIE ZOLNIERSKIE”; filtr „Nogi” w URL; propozycja ćwiczenia ma status `oczekuje` i nie jest widoczna dla innego konta. |
| onboarding.spec | 3 (część) | Gotowy plan → „Dodaj do moich planów” → kopia z pełnymi dniami → „Aktywuj plan”; szablon bez zmian. |
| auth.spec | 1, 8 | Przekierowanie `next`, ogólny komunikat błędu, konto zablokowane i niepotwierdzone, ciasteczko HttpOnly + SameSite=Lax, brak tokenu w localStorage, wylogowanie unieważnia sesję (401). |
| workout.spec | 4, 5 | Trening z planu: serie, timer przerwy, zakończenie, podsumowanie „Dzień planu zaliczony”, historia, pobranie CSV. |
| mobile.spec | 6 | 390 px: dolny pasek, brak przewijania w poziomie, stepper +2,5 kg, zakończenie treningu. |
| offline.spec | 6 | SW kontroluje stronę i ma rozgrzany cache; `setOffline`; start treningu offline; 2 serie; przeładowanie bez sieci zachowuje stan; po powrocie sieci serwer ma dokładnie 2 wykonane serie. |
| admin.spec | 7 | Statystyki, blokada i odblokowanie konta, akceptacja propozycji, dziennik zawiera decyzje i nie zawiera `haslo_hash`. |
| plans.spec | 3 | Edytor planu: walidacja pustego planu, ćwiczenie z bazy, ciężar, nadpisanie 2. tygodnia, zapis (sprawdzony w bazie); pusty ekran postępów bez błędu. |
| security.spec | 7, 8 | Mutacja bez `X-Seria` → 403, cudzy trening i plan → 404, zwykłe konto → 403 w `/api/admin/*` i „Brak dostępu” w `/admin`, `Cache-Control: no-store`. |

## Błędy znalezione i naprawione podczas testów

| Błąd | Wykrył | Poprawka |
|---|---|---|
| Start treningu offline powodował pełne przeładowanie strony (nieudane żądanie RSC po `router.replace`) | E2E offline | `history.replaceState` zamiast nawigacji routera (`start-screen.tsx`). |
| Szybkie wpisanie ciężaru i od razu „OK” mogło użyć nieaktualnej serii | E2E | Śledzenie zapisów w toku (`settled`, `freshSet`) w `workout/store.ts`. |
| Remis e1RM w „najlepszej serii” rozstrzygany przez błąd zmiennoprzecinkowy (100 × 1,1 ≠ 110) | Test jednostkowy | Porównanie z tolerancją `EPS` w `bestSet`. |
| Seed mógł utworzyć pomiar z datą w przyszłości | Przegląd danych | Pomijanie dat przyszłych. |
| Duplikaty etykiet osi Y wykresu postępów po zaokrągleniu | Przegląd UI | Formatowanie z 1 miejscem po przecinku. |
| `npm run db:reset` używał `prisma migrate reset` | Przegląd | Skrypt `scripts/reset-dev-db.ts` z potwierdzeniem `--tak` i blokadą w produkcji. |

## Sprawdzenia ręczne

- Porównanie zrzutów 1280 px i 390 px z PDF dla ekranów: logowanie, pulpit, baza ćwiczeń, gotowe plany, moje plany i edytor, trening, historia, postępy, panel administratora. Dopracowano kolory, odstępy, typografię i układ.
- Konsola przeglądarki na głównych ekranach po zalogowaniu (produkcja z CSP): brak naruszeń CSP i błędów JS. Jedyne wpisy to oczekiwane 401 sesji na stronie logowania.
- Korekta treningu w historii przelicza rekordy. Akceptacja i odrzucenie propozycji, blokada i odblokowanie, zapis szablonu i dziennik działają na danych demo.

## Niezweryfikowane

| Obszar | Stan | Jak zweryfikować |
|---|---|---|
| Fizyczne urządzenia Android (Chrome) i iOS (Safari) | **Nie testowano**: środowisko nie ma urządzeń. Testy mobilne to emulacja Chromium 390 px. Safari/WebKit nie był uruchamiany. | Lista kroków niżej. |
| Instalacja PWA (okno instalacji, tryb standalone) | Manifest, ikony i SW sprawdzone. Samej instalacji nie wykonano. | Krok 1–2 listy. |
| Konflikt dwóch urządzeń w UI | Logika serwera przetestowana (I). Ekran rozwiązywania konfliktu bez testu automatycznego. | Krok 6 listy. |
| Wygaśnięcie sesji przy niewysłanych zmianach, ostrzeżenie przy wylogowaniu z zaległościami | Zaimplementowane, bez testu automatycznego. | Krok 7–8 listy. |
| Edytor planu w UI: zmiana kolejności dni i ćwiczeń | Tworzenie planu z nadpisaniem tygodnia ma test E2E (plans.spec). Przesuwanie ↑/↓ i edycja istniejącego planu bez testu automatycznego. | Utwórz plan, przesuń ćwiczenia ↑/↓, zapisz, otwórz ponownie. |
| Usunięcie konta, eksport JSON, „Powtórz trening”, „Przerwij” | Zaimplementowane, bez testu automatycznego. | Ustawienia → Dane; Historia → Powtórz; Trening → Przerwij. |
| Wdrożenie HTTPS na serwerze | Nie wykonano (wymaga zgody i hostingu). Docker sprawdzony lokalnie po HTTP. | README → „Wdrożenie na serwer HTTPS”. |
| Limiter przy wielu instancjach | Limiter działa w pamięci jednego procesu. | Przy skalowaniu przenieść do Redis lub PostgreSQL. |

### Lista testów na fizycznych urządzeniach

1. **Android, Chrome**: otwórz adres HTTPS, zaloguj się, Ustawienia → Aplikacja → „Zainstaluj”. Uruchom z ekranu głównego: brak paska adresu, ikona SERIA.
2. **iOS, Safari**: Udostępnij → „Do ekranu początkowego”. Uruchom z ikony w trybie standalone.
3. Po zalogowaniu sprawdź w Ustawieniach → Aplikacja, że pole „Dane offline z” ma bieżącą datę (lub kliknij „Odśwież dane offline”). Włącz tryb samolotowy, zamknij aplikację całkowicie, otwórz ponownie: pulpit i ekran treningu działają.
4. Offline: rozpocznij trening, odhacz 3 serie, uruchom timer przerwy, zablokuj telefon na 1 minutę, odblokuj. Czas przerwy jest poprawny.
5. Offline: zakończ trening (podsumowanie tymczasowe). Wyłącz tryb samolotowy, otwórz aplikację: status „Zsynchronizowano”, w historii jeden trening, bez zdublowanych rekordów.
6. Dwa urządzenia na jednym koncie: rozpocznij trening na A (online), na B (offline) rozpocznij inny, potem przywróć sieć na B. Pojawia się ekran konfliktu, dane B nie giną.
7. Z niewysłanymi zmianami (offline) kliknij „Wyloguj”: pojawia się ostrzeżenie z opcjami.
8. Wyloguj się na serwerze (inna przeglądarka, zmiana hasła), wróć do aplikacji z lokalnym treningiem: prośba o ponowne logowanie tego samego konta, trening zachowany.
