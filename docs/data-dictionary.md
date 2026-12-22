# Słownik danych SERIA

Źródło prawdy: `prisma/schema.prisma` (modele, typy, klucze, indeksy) oraz `prisma/migrations/*/migration.sql` (CHECK, częściowe indeksy UNIQUE, wyzwalacze). Diagram: [`erd.mmd`](erd.mmd).

Konwencje:

- Tabele i kolumny mają polskie nazwy bez znaków diakrytycznych, zgodnie z ERD z PDF. Modele Prisma mają nazwy PascalCase z `@@map`.
- Klucze główne encji to UUID. Słowniki (`sprzet`, `partie_miesni`) mają klucze `SERIAL`.
- Wszystkie znaczniki czasu to `timestamptz(3)` (UTC w bazie, prezentacja w strefie użytkownika). Daty kalendarzowe (pomiar, start realizacji) to `date`.
- Ciężar `ciezar_kg` to zawsze **łączne zewnętrzne obciążenie serii**. Dla pary hantli 2 × 20 kg zapisujemy 40 kg, a UI pokazuje „2 × 20 kg”. Masa ciała nigdy nie jest doliczana.
- Identyfikatory treningów, ćwiczeń treningu i serii generuje klient (offline), więc nie mają wartości domyślnej w bazie.
- Kolumny `wersja` (`plany`, `treningi`, `cwiczenia_treningu`, `serie`) służą do optymistycznej kontroli współbieżności i wykrywania konfliktów.

## Zmiany względem ERD z PDF

ERD z PDF zawiera 16 tabel. Wszystkie zostały zachowane z tymi samymi nazwami i znaczeniem. Dodano 3 tabele i kilka kolumn wymaganych przez specyfikację:

| Zmiana | Powód |
|---|---|
| `cele_cwiczen_tygodni` (nowa) | Periodyzacja: cele ćwiczenia planu mogą się zmieniać z tygodnia na tydzień (np. „Periodyzacja falowa”). |
| `cele_realizacji` (nowa) | Progresja liniowa jest indywidualna dla realizacji i nie modyfikuje definicji planu ani historii. |
| `mutacje_klienta` (nowa) | Trwała deduplikacja mutacji offline po `client_mutation_id`. Gwarantuje brak duplikatów po utracie odpowiedzi. |
| `cwiczenia.grupa_dominujaca_id` | Sumowalne słupki „serie na partię” (sekcja 11 specyfikacji). |
| `cwiczenia.tryb_obciazenia`, `jednostronne` | Jednoznaczna interpretacja ciężaru (para hantli, masa ciała) i powtórzeń na stronę. |
| `cwiczenia_treningu.*` (migawka celu) | Późniejsze zmiany planu nie zmieniają trwającej sesji ani historii. |
| `treningi.zalicza_dzien`, `progresja_zastosowana`, `tydzien_realizacji` | Zaliczenie dnia tylko raz w tygodniu cyklu, progresja maksymalnie raz na trening. |
| `wersja`, `urzadzenie` | Wykrywanie konfliktów edycji między urządzeniami. |
| `dni_planu.zarchiwizowano` | Dnia powiązanego z historią nie usuwamy, tylko archiwizujemy. |

## Typy wyliczeniowe

| Typ | Wartości |
|---|---|
| `rola_uzytkownika` | `uzytkownik`, `admin` |
| `status_konta` | `aktywne`, `zablokowane`, `niepotwierdzone` |
| `typ_tokenu` | `odswiezanie` (sesja), `reset_hasla`, `weryfikacja` |
| `cel_planu` | `sila`, `hipertrofia`, `ogolna` |
| `poziom` | `poczatkujacy`, `sredni`, `zaawansowany` |
| `status_planu` | `szkic`, `opublikowany`, `zarchiwizowany` |
| `typ_pomiaru` | `ciezar_powtorzenia`, `powtorzenia`, `czas` |
| `status_cwiczenia` | `szkic`, `oczekuje`, `opublikowane`, `ukryte`, `odrzucone` |
| `tryb_obciazenia` | `calkowity` (sztanga, maszyna, wyciąg), `para` (dwa hantle), `masa_ciala` (ciężar = obciążenie dodatkowe) |
| `rola_partii` | `glowna`, `pomocnicza` |
| `status_treningu` | `w_toku`, `ukonczony`, `przerwany` |
| `typ_serii` | `rozgrzewkowa`, `robocza` |
| `typ_rekordu` | `1rm`, `e1rm`, `max_powtorzen`, `max_czas` |

„Aktywny” i „ukończony” plan nie są statusem definicji planu. Wynikają z `realizacje_planow`.

## Tabele

### uzytkownicy

Konto użytkownika lub administratora.

| Kolumna | Typ | Null | Opis / reguły |
|---|---|---|---|
| id | uuid PK | nie | |
| email | varchar(254) UNIQUE | nie | CHECK: zapisany po `trim` + `lower`, zawiera `@`. |
| haslo_hash | varchar(255) | nie | Argon2id. Nigdy nie trafia do odpowiedzi API ani dziennika. |
| nazwa_wyswietlana | varchar(60) | nie | CHECK: niepusta. |
| rola | rola_uzytkownika | nie | Domyślnie `uzytkownik`. Rejestracja nie pozwala ustawić `admin`. |
| status | status_konta | nie | Domyślnie `niepotwierdzone` do weryfikacji e-mail. |
| cel_tygodniowy | int | nie | CHECK 1–14, domyślnie 3. |
| strefa_czasowa | varchar(64) | nie | Strefa IANA, domyślnie `Europe/Warsaw`. Granice dni i tygodni (pn–nd). |
| przerwa_domyslna_s | int | nie | CHECK 0–1800. |
| email_zweryfikowano, ostatnie_logowanie | timestamptz | tak | |
| utworzono, zmieniono | timestamptz | nie | |

### tokeny_autoryzacji

Sesje (`odswiezanie`) oraz tokeny jednorazowe (reset hasła, weryfikacja e-mail).

| Kolumna | Typ | Opis |
|---|---|---|
| token_hash | varchar(128) UNIQUE | SHA-256 tokenu. Jawny token istnieje tylko w ciasteczku lub linku e-mail. |
| typ | typ_tokenu | |
| wygasa | timestamptz | CHECK `wygasa > utworzono`. Sesja: 12 h, z „Zapamiętaj mnie” 30 dni. Reset hasła: 1 h. Weryfikacja e-mail: 24 h. |
| uzyto | timestamptz null | `null` = aktywny. Dla sesji to moment unieważnienia (wylogowanie, blokada, zmiana hasła). |
| zapamietaj, ostatnio_uzyto | | Przedłużanie i rotacja sesji. |

Usuwane kaskadowo z kontem.

### dziennik_zdarzen

Audyt operacji administracyjnych i istotnych korekt. Wpis powstaje w tej samej transakcji co zmiana.

| Kolumna | Opis |
|---|---|
| wykonawca_id | FK → uzytkownicy, `SET NULL` po usunięciu konta. |
| akcja | `rejestracja`, `weryfikacja_email`, `zmiana_hasla`, `reset_hasla`, `usuniecie_konta`, `utworzenie_konta`, `edycja_konta`, `blokada_konta`, `odblokowanie_konta`, `zmiana_roli`, `wymuszenie_resetu_hasla`, `propozycja_cwiczenia`, `akceptacja_cwiczenia`, `odrzucenie_cwiczenia`, `utworzenie_cwiczenia`, `utworzenie_szablonu`, `edycja_szablonu`, `korekta_treningu`, `usuniecie_treningu`. |
| typ_obiektu, obiekt_id | Np. `uzytkownik` + UUID. |
| dane | JSON, ograniczony rozmiar. Klucze pasujące do `haslo|password|token|hash|secret` są maskowane jako `[ukryte]`. |

W UI tylko do odczytu.

### pomiary_ciala

| Kolumna | Opis |
|---|---|
| uzytkownik_id + data_pomiaru | UNIQUE: jeden pomiar dziennie. |
| masa_kg | decimal(5,2), CHECK 0 < x < 500. |
| tkanka_tluszczowa_proc | decimal(4,1) null, CHECK 0–100. |

Dane prywatne. Administrator nie ma do nich dostępu przez API.

### sprzet, partie_miesni

- `sprzet`: słownik (Sztanga, Hantle, Maszyna, Masa ciała, Wyciąg, …). Nazwa unikalna i niepusta.
- `partie_miesni`: dwupoziomowa hierarchia. Rekordy z `nadrzedna_id = null` to grupy (Klatka, Plecy, Nogi, Barki, Ramiona, Brzuch). Pozostałe to mięśnie należące do grupy. CHECK: element nie jest własnym rodzicem.

### cwiczenia

| Kolumna | Opis |
|---|---|
| nazwa, nazwa_szukaj | Nazwa i jej postać do wyszukiwania (małe litery, bez polskich znaków). Częściowy UNIQUE `lower(nazwa)` wśród `opublikowane`/`ukryte`. |
| slug | UNIQUE, CHECK formatu `a-z0-9-`. |
| typ_pomiaru, poziom, sprzet_id, tryb_obciazenia, jednostronne | |
| grupa_dominujaca_id | Grupa liczona w „seriach na partię”. `null` = pierwsza partia główna. |
| technika | Kroki techniki, jeden w linii. |
| media_url | CHECK: tylko `https://`. Walidacja aplikacji odrzuca adresy prywatne i lokalne. Serwer nie pobiera tego adresu. |
| status | `oczekuje` = propozycja użytkownika (widoczna tylko dla autora i admina). `ukryte` = niedostępne do nowych planów, historia zostaje. CHECK: `odrzucone` wymaga `powod_decyzji`. |
| autor_id, zatwierdzil_id, powod_decyzji, decyzja_data | Obsługa propozycji. |

`cwiczenia_partie`: PK (`cwiczenie_id`, `partia_id`), `rola` = `glowna` | `pomocnicza`.

### plany

| Kolumna | Opis |
|---|---|
| wlasciciel_id | `null` = szablon systemowy. CHECK `szablon = (wlasciciel_id IS NULL)`. |
| plan_zrodlowy_id | Skąd skopiowano (`SET NULL`). Kopia jest w pełni niezależna. |
| liczba_tygodni | CHECK 1–52. |
| krok_progresji_kg | `null` = bez automatycznej progresji. CHECK 0 < x ≤ 50. |
| szacowany_czas_min | CHECK 5–600. |
| status | `szkic` / `opublikowany` / `zarchiwizowany`. Aktywować można tylko `opublikowany` z ≥ 1 dniem i ćwiczeniem w każdym dniu. |
| wersja | Inkrementowana przy zapisie. Edytor wysyła ją i dostaje 409 przy konflikcie. |

### dni_planu, cwiczenia_planu, cele_cwiczen_tygodni

- `dni_planu`: UNIQUE (`plan_id`, `kolejnosc`). Dzień powiązany z historią jest archiwizowany (`zarchiwizowano`), a nie usuwany.
- `cwiczenia_planu`: cel bazowy. Serie 1–20; powtórzenia 1–100 albo czas 1–7200 s (zależnie od typu pomiaru); ciężar kg 0–1000 albo `procent_1rm` 0–120; przerwa 0–1800 s. UNIQUE (`dzien_planu_id`, `kolejnosc`).
- `cele_cwiczen_tygodni`: nadpisanie celu w tygodniu `tydzien` (1–52). `null` w kolumnie oznacza wartość bazową. UNIQUE (`cwiczenie_planu_id`, `tydzien`).

### realizacje_planow

Jedno uruchomienie planu przez użytkownika.

| Kolumna | Opis |
|---|---|
| biezacy_tydzien | Numer cyklu dni (od 1). Rośnie dopiero po zaliczeniu wszystkich dni, a nie po 7 dniach kalendarza. |
| aktywna | Częściowy UNIQUE: maksymalnie jedna aktywna realizacja na użytkownika. CHECK: aktywna nie ma daty zakończenia. |
| powod_zakonczenia | `ukonczona`, `zakonczona_wczesniej`, `zastapiona`. |

Wyzwalacz `realizacje_wlasciciel`: realizacja może dotyczyć tylko własnego planu użytkownika (szablon trzeba najpierw skopiować).

### cele_realizacji

Aktualny cel ciężaru ćwiczenia planu w danej realizacji po progresji liniowej. UNIQUE (`realizacja_id`, `cwiczenie_planu_id`). `poprzedni_ciezar_kg` i `zrodlowy_trening_id` służą do podsumowania i odrzucenia propozycji.

### treningi

| Kolumna | Opis |
|---|---|
| id | UUID z klienta. |
| realizacja_id, dzien_planu_id | `null` = trening dowolny. Wyzwalacz `treningi_spojnosc`: realizacja należy do użytkownika, a dzień do planu realizacji. |
| tytul, nazwa_planu, tydzien_realizacji | Kopie z chwili startu. |
| status | Częściowy UNIQUE: maksymalnie jeden `w_toku` na użytkownika. CHECK: `w_toku` ⇔ brak `zakonczono`, `zakonczono ≥ rozpoczeto`. |
| zalicza_dzien | Ustawiane przy ukończeniu, gdy dzień nie był jeszcze zaliczony w bieżącym tygodniu cyklu. |
| progresja_zastosowana | Znacznik, że progresja liniowa została już policzona (maksymalnie raz). |
| wersja, urzadzenie | Konflikty edycji. |

### cwiczenia_treningu

Ćwiczenie w sesji z **migawką celu**: `nazwa_cwiczenia`, `typ_pomiaru`, `tryb_obciazenia`, `cel_*` i `podstawa_ciezaru` (np. „75% z e1RM 140 kg (szacunek)”). Nazwa, typ i tryb serwer zawsze bierze z bazy, nie od klienta. UNIQUE (`trening_id`, `kolejnosc`).

### serie

| Kolumna | Opis |
|---|---|
| numer | UNIQUE w ćwiczeniu, po zakończeniu numeracja jest wyrównywana. |
| typ | `rozgrzewkowa` / `robocza`. |
| ciezar_kg | 0–1000, obciążenie łączne. |
| powtorzenia | 0–500. Wykonana seria musi mieć > 0. |
| czas_s | 1–7200. |
| rpe | 1–10 w krokach 0,5 (CHECK `rpe*2 = trunc(rpe*2)`). Wartość informacyjna. |
| wykonano | `null` = nieodhaczona: nie wchodzi do statystyk i jest usuwana przy zakończeniu. CHECK: wykonana ma powtórzenia lub czas. |

### rekordy

Zdarzenia ustanowienia rekordu (historia PR). Aktualny rekord to maksimum wartości danego typu dla ćwiczenia.

- UNIQUE (`uzytkownik_id`, `cwiczenie_id`, `typ`, `seria_id`): replay nie tworzy duplikatów.
- Wyzwalacz `rekordy_spojnosc`: seria źródłowa należy do tego samego użytkownika i ćwiczenia.
- Przeliczane deterministycznie (`src/server/records.ts`) po ukończeniu, korekcie i usunięciu treningu.
- Kolejność: moment wykonania serii (ograniczony do ram treningu), potem `numer`, potem `id`. Nowy rekord tylko przy wyniku ściśle większym.

### mutacje_klienta

Deduplikacja synchronizacji: UNIQUE (`uzytkownik_id`, `client_mutation_id`) oraz zapisany `wynik`. Ponowne wysłanie tej samej mutacji zwraca status `duplikat` z pierwotnym wynikiem.

## Definicje metryk

Jedna implementacja: `src/lib/metrics.ts`. Używają jej API, UI i testy.

| Metryka | Definicja |
|---|---|
| Czas treningu | `zakonczono − rozpoczeto` (w toku: `teraz − rozpoczeto`), nigdy ujemny. |
| Objętość | Σ `ciezar_kg × powtorzenia` wszystkich **wykonanych** serii (z rozgrzewkami) ćwiczeń typu `ciezar_powtorzenia`. Okresy liczą tylko ukończone treningi. 1000 kg = 1 t. |
| Serie (historia) | Wszystkie wykonane serie. |
| Serie robocze (trening) | Wykonane serie typu `robocza` / zaplanowane serie robocze. |
| 1RM | Maksymalny ciężar wykonanej serii roboczej z dokładnie 1 powtórzeniem. |
| e1RM („Szacowany 1RM”) | Epley: `ciężar × (1 + powt./30)`, a dla 1 powtórzenia sam ciężar. Tylko wykonane serie robocze, ciężar > 0, 1–10 powtórzeń. |
| Najlepsza seria | Najwyższy e1RM. Przy remisie decyduje większy ciężar, potem więcej powtórzeń, potem wcześniejsza seria. Bez e1RM: ciężar, potem powtórzenia. Dla typu `powtorzenia`: maksimum powtórzeń. Dla `czas`: najdłuższy czas. |
| Serie na partię | Wykonane serie robocze ukończonych treningów przypisane do grupy dominującej ćwiczenia (lub pierwszej partii głównej). |
| Tydzień | Poniedziałek–niedziela w strefie użytkownika (poprawne przy zmianie czasu). |
