-- SERIA: dodatkowe reguły integralności, których Prisma nie wyraża w schemacie.
-- (CHECK, częściowe indeksy UNIQUE, indeksy funkcyjne)

-- ───────── uzytkownicy ─────────
ALTER TABLE "uzytkownicy"
  ADD CONSTRAINT "uzytkownicy_email_znormalizowany" CHECK (email = lower(btrim(email)) AND position('@' in email) > 1),
  ADD CONSTRAINT "uzytkownicy_cel_tygodniowy_zakres" CHECK (cel_tygodniowy BETWEEN 1 AND 14),
  ADD CONSTRAINT "uzytkownicy_przerwa_zakres" CHECK (przerwa_domyslna_s BETWEEN 0 AND 1800),
  ADD CONSTRAINT "uzytkownicy_nazwa_niepusta" CHECK (length(btrim(nazwa_wyswietlana)) > 0);

-- ───────── tokeny ─────────
ALTER TABLE "tokeny_autoryzacji"
  ADD CONSTRAINT "tokeny_wygasa_po_utworzeniu" CHECK (wygasa > utworzono);

-- ───────── pomiary ─────────
ALTER TABLE "pomiary_ciala"
  ADD CONSTRAINT "pomiary_masa_dodatnia" CHECK (masa_kg > 0 AND masa_kg < 500),
  ADD CONSTRAINT "pomiary_tkanka_zakres" CHECK (tkanka_tluszczowa_proc IS NULL OR (tkanka_tluszczowa_proc >= 0 AND tkanka_tluszczowa_proc <= 100));

-- ───────── słowniki ─────────
ALTER TABLE "sprzet" ADD CONSTRAINT "sprzet_nazwa_niepusta" CHECK (length(btrim(nazwa)) > 0);
ALTER TABLE "partie_miesni"
  ADD CONSTRAINT "partie_nazwa_niepusta" CHECK (length(btrim(nazwa)) > 0),
  ADD CONSTRAINT "partie_nie_wlasnym_rodzicem" CHECK (nadrzedna_id IS NULL OR nadrzedna_id <> id);

-- ───────── ćwiczenia ─────────
ALTER TABLE "cwiczenia"
  ADD CONSTRAINT "cwiczenia_slug_format" CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT "cwiczenia_nazwa_niepusta" CHECK (length(btrim(nazwa)) > 1),
  ADD CONSTRAINT "cwiczenia_media_https" CHECK (media_url IS NULL OR media_url ~ '^https://'),
  ADD CONSTRAINT "cwiczenia_odrzucenie_z_powodem" CHECK (status <> 'odrzucone' OR powod_decyzji IS NOT NULL);
-- unikalna nazwa wśród ćwiczeń widocznych w katalogu (bez względu na wielkość liter)
CREATE UNIQUE INDEX "cwiczenia_nazwa_opublikowane_uq" ON "cwiczenia" (lower(nazwa)) WHERE status IN ('opublikowane', 'ukryte');

-- ───────── plany ─────────
ALTER TABLE "plany"
  ADD CONSTRAINT "plany_szablon_bez_wlasciciela" CHECK (szablon = (wlasciciel_id IS NULL)),
  ADD CONSTRAINT "plany_nie_kopia_siebie" CHECK (plan_zrodlowy_id IS NULL OR plan_zrodlowy_id <> id),
  ADD CONSTRAINT "plany_liczba_tygodni_zakres" CHECK (liczba_tygodni BETWEEN 1 AND 52),
  ADD CONSTRAINT "plany_krok_progresji_dodatni" CHECK (krok_progresji_kg IS NULL OR (krok_progresji_kg > 0 AND krok_progresji_kg <= 50)),
  ADD CONSTRAINT "plany_czas_zakres" CHECK (szacowany_czas_min IS NULL OR szacowany_czas_min BETWEEN 5 AND 600),
  ADD CONSTRAINT "plany_wersja_dodatnia" CHECK (wersja >= 1),
  ADD CONSTRAINT "plany_nazwa_niepusta" CHECK (length(btrim(nazwa)) > 0);

ALTER TABLE "dni_planu"
  ADD CONSTRAINT "dni_planu_kolejnosc_dodatnia" CHECK (kolejnosc >= 1),
  ADD CONSTRAINT "dni_planu_nazwa_niepusta" CHECK (length(btrim(nazwa)) > 0);

ALTER TABLE "cwiczenia_planu"
  ADD CONSTRAINT "cwiczenia_planu_kolejnosc_dodatnia" CHECK (kolejnosc >= 1),
  ADD CONSTRAINT "cwiczenia_planu_serie" CHECK (docelowe_serie BETWEEN 1 AND 20),
  ADD CONSTRAINT "cwiczenia_planu_powtorzenia" CHECK (docelowe_powtorzenia IS NULL OR docelowe_powtorzenia BETWEEN 1 AND 100),
  ADD CONSTRAINT "cwiczenia_planu_ciezar" CHECK (docelowy_ciezar_kg IS NULL OR (docelowy_ciezar_kg >= 0 AND docelowy_ciezar_kg <= 1000)),
  ADD CONSTRAINT "cwiczenia_planu_procent" CHECK (procent_1rm IS NULL OR (procent_1rm > 0 AND procent_1rm <= 120)),
  ADD CONSTRAINT "cwiczenia_planu_czas" CHECK (docelowy_czas_s IS NULL OR docelowy_czas_s BETWEEN 1 AND 7200),
  ADD CONSTRAINT "cwiczenia_planu_przerwa" CHECK (przerwa_s BETWEEN 0 AND 1800);

ALTER TABLE "cele_cwiczen_tygodni"
  ADD CONSTRAINT "cele_tyg_tydzien" CHECK (tydzien BETWEEN 1 AND 52),
  ADD CONSTRAINT "cele_tyg_serie" CHECK (docelowe_serie IS NULL OR docelowe_serie BETWEEN 1 AND 20),
  ADD CONSTRAINT "cele_tyg_powtorzenia" CHECK (docelowe_powtorzenia IS NULL OR docelowe_powtorzenia BETWEEN 1 AND 100),
  ADD CONSTRAINT "cele_tyg_ciezar" CHECK (docelowy_ciezar_kg IS NULL OR (docelowy_ciezar_kg >= 0 AND docelowy_ciezar_kg <= 1000)),
  ADD CONSTRAINT "cele_tyg_procent" CHECK (procent_1rm IS NULL OR (procent_1rm > 0 AND procent_1rm <= 120)),
  ADD CONSTRAINT "cele_tyg_czas" CHECK (docelowy_czas_s IS NULL OR docelowy_czas_s BETWEEN 1 AND 7200),
  ADD CONSTRAINT "cele_tyg_przerwa" CHECK (przerwa_s IS NULL OR przerwa_s BETWEEN 0 AND 1800);

ALTER TABLE "cele_realizacji"
  ADD CONSTRAINT "cele_realizacji_ciezar" CHECK (ciezar_kg >= 0 AND ciezar_kg <= 1000);

-- ───────── realizacje ─────────
ALTER TABLE "realizacje_planow"
  ADD CONSTRAINT "realizacje_tydzien_dodatni" CHECK (biezacy_tydzien >= 1),
  ADD CONSTRAINT "realizacje_daty" CHECK (data_zakonczenia IS NULL OR data_zakonczenia >= data_startu),
  ADD CONSTRAINT "realizacje_aktywna_bez_konca" CHECK (NOT aktywna OR data_zakonczenia IS NULL);
-- maksymalnie jedna aktywna realizacja na użytkownika (ochrona przed race condition na poziomie bazy)
CREATE UNIQUE INDEX "realizacje_jedna_aktywna_uq" ON "realizacje_planow" (uzytkownik_id) WHERE aktywna;

-- ───────── treningi ─────────
ALTER TABLE "treningi"
  ADD CONSTRAINT "treningi_daty" CHECK (zakonczono IS NULL OR zakonczono >= rozpoczeto),
  ADD CONSTRAINT "treningi_status_zakonczenie" CHECK ((status = 'w_toku') = (zakonczono IS NULL)),
  ADD CONSTRAINT "treningi_tytul_niepusty" CHECK (length(btrim(tytul)) > 0),
  ADD CONSTRAINT "treningi_tydzien" CHECK (tydzien_realizacji IS NULL OR tydzien_realizacji >= 1),
  ADD CONSTRAINT "treningi_dzien_wymaga_realizacji" CHECK (dzien_planu_id IS NULL OR realizacja_id IS NOT NULL OR status <> 'w_toku');
-- maksymalnie jeden trening w toku na użytkownika
CREATE UNIQUE INDEX "treningi_jeden_w_toku_uq" ON "treningi" (uzytkownik_id) WHERE status = 'w_toku';

ALTER TABLE "cwiczenia_treningu"
  ADD CONSTRAINT "cwiczenia_treningu_kolejnosc" CHECK (kolejnosc >= 1),
  ADD CONSTRAINT "cwiczenia_treningu_cel_serie" CHECK (cel_serie IS NULL OR cel_serie BETWEEN 0 AND 20),
  ADD CONSTRAINT "cwiczenia_treningu_cel_ciezar" CHECK (cel_ciezar_kg IS NULL OR cel_ciezar_kg >= 0),
  ADD CONSTRAINT "cwiczenia_treningu_cel_przerwa" CHECK (cel_przerwa_s IS NULL OR cel_przerwa_s >= 0);

ALTER TABLE "serie"
  ADD CONSTRAINT "serie_numer_dodatni" CHECK (numer >= 1),
  ADD CONSTRAINT "serie_ciezar" CHECK (ciezar_kg IS NULL OR (ciezar_kg >= 0 AND ciezar_kg <= 1000)),
  ADD CONSTRAINT "serie_powtorzenia" CHECK (powtorzenia IS NULL OR (powtorzenia >= 0 AND powtorzenia <= 500)),
  ADD CONSTRAINT "serie_powtorzenia_wykonanej" CHECK (wykonano IS NULL OR powtorzenia IS NULL OR powtorzenia > 0),
  ADD CONSTRAINT "serie_czas" CHECK (czas_s IS NULL OR (czas_s > 0 AND czas_s <= 7200)),
  ADD CONSTRAINT "serie_rpe" CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10 AND (rpe * 2) = trunc(rpe * 2))),
  ADD CONSTRAINT "serie_wykonana_ma_wynik" CHECK (wykonano IS NULL OR powtorzenia IS NOT NULL OR czas_s IS NOT NULL);

-- ───────── rekordy ─────────
ALTER TABLE "rekordy"
  ADD CONSTRAINT "rekordy_wartosc_dodatnia" CHECK (wartosc > 0);

-- ───────── spójność właściciela (wyzwalacze) ─────────
-- Realizacja musi należeć do właściciela planu (lub dotyczyć jego własnego planu).
CREATE OR REPLACE FUNCTION seria_sprawdz_realizacje() RETURNS trigger AS $$
DECLARE wl uuid;
BEGIN
  SELECT wlasciciel_id INTO wl FROM plany WHERE id = NEW.plan_id;
  IF wl IS DISTINCT FROM NEW.uzytkownik_id THEN
    RAISE EXCEPTION 'Realizacja może dotyczyć wyłącznie własnego planu' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "realizacje_wlasciciel" BEFORE INSERT OR UPDATE OF plan_id, uzytkownik_id ON "realizacje_planow"
  FOR EACH ROW EXECUTE FUNCTION seria_sprawdz_realizacje();

-- Trening: realizacja należy do użytkownika, a dzień należy do planu tej realizacji.
CREATE OR REPLACE FUNCTION seria_sprawdz_trening() RETURNS trigger AS $$
DECLARE r_user uuid; r_plan uuid; d_plan uuid;
BEGIN
  IF NEW.realizacja_id IS NOT NULL THEN
    SELECT uzytkownik_id, plan_id INTO r_user, r_plan FROM realizacje_planow WHERE id = NEW.realizacja_id;
    IF r_user IS DISTINCT FROM NEW.uzytkownik_id THEN
      RAISE EXCEPTION 'Realizacja nie należy do użytkownika treningu' USING ERRCODE = '23514';
    END IF;
    IF NEW.dzien_planu_id IS NOT NULL THEN
      SELECT plan_id INTO d_plan FROM dni_planu WHERE id = NEW.dzien_planu_id;
      IF d_plan IS DISTINCT FROM r_plan THEN
        RAISE EXCEPTION 'Dzień planu nie należy do planu realizacji' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "treningi_spojnosc" BEFORE INSERT OR UPDATE OF realizacja_id, dzien_planu_id, uzytkownik_id ON "treningi"
  FOR EACH ROW EXECUTE FUNCTION seria_sprawdz_trening();

-- Rekord musi wskazywać serię z treningu tego samego użytkownika i tego samego ćwiczenia.
CREATE OR REPLACE FUNCTION seria_sprawdz_rekord() RETURNS trigger AS $$
DECLARE t_user uuid; c_id uuid;
BEGIN
  SELECT t.uzytkownik_id, ct.cwiczenie_id INTO t_user, c_id
    FROM serie s JOIN cwiczenia_treningu ct ON ct.id = s.cwiczenie_treningu_id JOIN treningi t ON t.id = ct.trening_id
   WHERE s.id = NEW.seria_id;
  IF t_user IS DISTINCT FROM NEW.uzytkownik_id OR c_id IS DISTINCT FROM NEW.cwiczenie_id THEN
    RAISE EXCEPTION 'Rekord niezgodny z serią źródłową' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "rekordy_spojnosc" BEFORE INSERT OR UPDATE ON "rekordy"
  FOR EACH ROW EXECUTE FUNCTION seria_sprawdz_rekord();
