-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "rola_uzytkownika" AS ENUM ('uzytkownik', 'admin');

-- CreateEnum
CREATE TYPE "status_konta" AS ENUM ('aktywne', 'zablokowane', 'niepotwierdzone');

-- CreateEnum
CREATE TYPE "typ_tokenu" AS ENUM ('odswiezanie', 'reset_hasla', 'weryfikacja');

-- CreateEnum
CREATE TYPE "cel_planu" AS ENUM ('sila', 'hipertrofia', 'ogolna');

-- CreateEnum
CREATE TYPE "poziom" AS ENUM ('poczatkujacy', 'sredni', 'zaawansowany');

-- CreateEnum
CREATE TYPE "status_planu" AS ENUM ('szkic', 'opublikowany', 'zarchiwizowany');

-- CreateEnum
CREATE TYPE "typ_pomiaru" AS ENUM ('ciezar_powtorzenia', 'powtorzenia', 'czas');

-- CreateEnum
CREATE TYPE "status_cwiczenia" AS ENUM ('szkic', 'oczekuje', 'opublikowane', 'ukryte', 'odrzucone');

-- CreateEnum
CREATE TYPE "tryb_obciazenia" AS ENUM ('calkowity', 'para', 'masa_ciala');

-- CreateEnum
CREATE TYPE "rola_partii" AS ENUM ('glowna', 'pomocnicza');

-- CreateEnum
CREATE TYPE "status_treningu" AS ENUM ('w_toku', 'ukonczony', 'przerwany');

-- CreateEnum
CREATE TYPE "typ_serii" AS ENUM ('rozgrzewkowa', 'robocza');

-- CreateEnum
CREATE TYPE "typ_rekordu" AS ENUM ('1rm', 'e1rm', 'max_powtorzen', 'max_czas');

-- CreateTable
CREATE TABLE "uzytkownicy" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "haslo_hash" VARCHAR(255) NOT NULL,
    "nazwa_wyswietlana" VARCHAR(60) NOT NULL,
    "rola" "rola_uzytkownika" NOT NULL DEFAULT 'uzytkownik',
    "status" "status_konta" NOT NULL DEFAULT 'niepotwierdzone',
    "cel_tygodniowy" INTEGER NOT NULL DEFAULT 3,
    "strefa_czasowa" VARCHAR(64) NOT NULL DEFAULT 'Europe/Warsaw',
    "przerwa_domyslna_s" INTEGER NOT NULL DEFAULT 120,
    "email_zweryfikowano" TIMESTAMPTZ(3),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ostatnie_logowanie" TIMESTAMPTZ(3),

    CONSTRAINT "uzytkownicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokeny_autoryzacji" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "typ" "typ_tokenu" NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "wygasa" TIMESTAMPTZ(3) NOT NULL,
    "uzyto" TIMESTAMPTZ(3),
    "zapamietaj" BOOLEAN NOT NULL DEFAULT false,
    "ostatnio_uzyto" TIMESTAMPTZ(3),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokeny_autoryzacji_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dziennik_zdarzen" (
    "id" UUID NOT NULL,
    "wykonawca_id" UUID,
    "akcja" VARCHAR(64) NOT NULL,
    "typ_obiektu" VARCHAR(64) NOT NULL,
    "obiekt_id" VARCHAR(64),
    "dane" JSONB,
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dziennik_zdarzen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pomiary_ciala" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "data_pomiaru" DATE NOT NULL,
    "masa_kg" DECIMAL(5,2) NOT NULL,
    "tkanka_tluszczowa_proc" DECIMAL(4,1),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pomiary_ciala_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprzet" (
    "id" SERIAL NOT NULL,
    "nazwa" VARCHAR(60) NOT NULL,

    CONSTRAINT "sprzet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partie_miesni" (
    "id" SERIAL NOT NULL,
    "nazwa" VARCHAR(60) NOT NULL,
    "nadrzedna_id" INTEGER,
    "kolejnosc" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "partie_miesni_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cwiczenia" (
    "id" UUID NOT NULL,
    "nazwa" VARCHAR(80) NOT NULL,
    "nazwa_szukaj" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(96) NOT NULL,
    "typ_pomiaru" "typ_pomiaru" NOT NULL,
    "poziom" "poziom" NOT NULL,
    "sprzet_id" INTEGER NOT NULL,
    "tryb_obciazenia" "tryb_obciazenia" NOT NULL DEFAULT 'calkowity',
    "jednostronne" BOOLEAN NOT NULL DEFAULT false,
    "grupa_dominujaca_id" INTEGER,
    "technika" TEXT,
    "media_url" VARCHAR(500),
    "status" "status_cwiczenia" NOT NULL DEFAULT 'szkic',
    "autor_id" UUID,
    "zatwierdzil_id" UUID,
    "powod_decyzji" VARCHAR(500),
    "decyzja_data" TIMESTAMPTZ(3),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cwiczenia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cwiczenia_partie" (
    "cwiczenie_id" UUID NOT NULL,
    "partia_id" INTEGER NOT NULL,
    "rola" "rola_partii" NOT NULL,

    CONSTRAINT "cwiczenia_partie_pkey" PRIMARY KEY ("cwiczenie_id","partia_id")
);

-- CreateTable
CREATE TABLE "plany" (
    "id" UUID NOT NULL,
    "wlasciciel_id" UUID,
    "plan_zrodlowy_id" UUID,
    "szablon" BOOLEAN NOT NULL DEFAULT false,
    "nazwa" VARCHAR(80) NOT NULL,
    "opis" VARCHAR(500),
    "cel" "cel_planu" NOT NULL,
    "poziom" "poziom" NOT NULL,
    "liczba_tygodni" INTEGER NOT NULL,
    "krok_progresji_kg" DECIMAL(5,2),
    "szacowany_czas_min" INTEGER,
    "status" "status_planu" NOT NULL DEFAULT 'szkic',
    "wersja" INTEGER NOT NULL DEFAULT 1,
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plany_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "realizacje_planow" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "data_startu" DATE NOT NULL,
    "biezacy_tydzien" INTEGER NOT NULL DEFAULT 1,
    "aktywna" BOOLEAN NOT NULL DEFAULT true,
    "data_zakonczenia" DATE,
    "powod_zakonczenia" VARCHAR(20),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "realizacje_planow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dni_planu" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "kolejnosc" INTEGER NOT NULL,
    "nazwa" VARCHAR(60) NOT NULL,
    "zarchiwizowano" TIMESTAMPTZ(3),

    CONSTRAINT "dni_planu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cwiczenia_planu" (
    "id" UUID NOT NULL,
    "dzien_planu_id" UUID NOT NULL,
    "cwiczenie_id" UUID NOT NULL,
    "kolejnosc" INTEGER NOT NULL,
    "docelowe_serie" INTEGER NOT NULL,
    "docelowe_powtorzenia" INTEGER,
    "docelowy_ciezar_kg" DECIMAL(6,2),
    "procent_1rm" DECIMAL(5,2),
    "docelowy_czas_s" INTEGER,
    "przerwa_s" INTEGER NOT NULL DEFAULT 90,

    CONSTRAINT "cwiczenia_planu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cele_cwiczen_tygodni" (
    "id" UUID NOT NULL,
    "cwiczenie_planu_id" UUID NOT NULL,
    "tydzien" INTEGER NOT NULL,
    "docelowe_serie" INTEGER,
    "docelowe_powtorzenia" INTEGER,
    "docelowy_ciezar_kg" DECIMAL(6,2),
    "procent_1rm" DECIMAL(5,2),
    "docelowy_czas_s" INTEGER,
    "przerwa_s" INTEGER,

    CONSTRAINT "cele_cwiczen_tygodni_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cele_realizacji" (
    "id" UUID NOT NULL,
    "realizacja_id" UUID NOT NULL,
    "cwiczenie_planu_id" UUID NOT NULL,
    "ciezar_kg" DECIMAL(6,2) NOT NULL,
    "poprzedni_ciezar_kg" DECIMAL(6,2),
    "zrodlowy_trening_id" UUID,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cele_realizacji_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treningi" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "realizacja_id" UUID,
    "dzien_planu_id" UUID,
    "tytul" VARCHAR(80) NOT NULL,
    "nazwa_planu" VARCHAR(80),
    "tydzien_realizacji" INTEGER,
    "rozpoczeto" TIMESTAMPTZ(3) NOT NULL,
    "zakonczono" TIMESTAMPTZ(3),
    "status" "status_treningu" NOT NULL DEFAULT 'w_toku',
    "notatki" VARCHAR(2000),
    "progresja_zastosowana" TIMESTAMPTZ(3),
    "zalicza_dzien" BOOLEAN NOT NULL DEFAULT false,
    "wersja" INTEGER NOT NULL DEFAULT 1,
    "urzadzenie" VARCHAR(64),
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "treningi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cwiczenia_treningu" (
    "id" UUID NOT NULL,
    "trening_id" UUID NOT NULL,
    "cwiczenie_id" UUID NOT NULL,
    "cwiczenie_planu_id" UUID,
    "kolejnosc" INTEGER NOT NULL,
    "notatka" VARCHAR(1000),
    "nazwa_cwiczenia" VARCHAR(80) NOT NULL,
    "typ_pomiaru" "typ_pomiaru" NOT NULL,
    "tryb_obciazenia" "tryb_obciazenia" NOT NULL,
    "cel_serie" INTEGER,
    "cel_powtorzenia" INTEGER,
    "cel_czas_s" INTEGER,
    "cel_ciezar_kg" DECIMAL(6,2),
    "cel_procent_1rm" DECIMAL(5,2),
    "cel_przerwa_s" INTEGER,
    "podstawa_ciezaru" VARCHAR(120),
    "wersja" INTEGER NOT NULL DEFAULT 1,
    "urzadzenie" VARCHAR(64),
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cwiczenia_treningu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "serie" (
    "id" UUID NOT NULL,
    "cwiczenie_treningu_id" UUID NOT NULL,
    "numer" INTEGER NOT NULL,
    "typ" "typ_serii" NOT NULL DEFAULT 'robocza',
    "ciezar_kg" DECIMAL(6,2),
    "powtorzenia" INTEGER,
    "czas_s" INTEGER,
    "rpe" DECIMAL(3,1),
    "wykonano" TIMESTAMPTZ(3),
    "wersja" INTEGER NOT NULL DEFAULT 1,
    "urzadzenie" VARCHAR(64),
    "zmieniono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "serie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rekordy" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "cwiczenie_id" UUID NOT NULL,
    "seria_id" UUID NOT NULL,
    "typ" "typ_rekordu" NOT NULL,
    "wartosc" DECIMAL(10,4) NOT NULL,
    "ustanowiono" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rekordy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mutacje_klienta" (
    "id" UUID NOT NULL,
    "uzytkownik_id" UUID NOT NULL,
    "client_mutation_id" UUID NOT NULL,
    "typ" VARCHAR(48) NOT NULL,
    "wynik" JSONB NOT NULL,
    "utworzono" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mutacje_klienta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uzytkownicy_email_key" ON "uzytkownicy"("email");

-- CreateIndex
CREATE INDEX "uzytkownicy_rola_status_idx" ON "uzytkownicy"("rola", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tokeny_autoryzacji_token_hash_key" ON "tokeny_autoryzacji"("token_hash");

-- CreateIndex
CREATE INDEX "tokeny_autoryzacji_uzytkownik_id_typ_idx" ON "tokeny_autoryzacji"("uzytkownik_id", "typ");

-- CreateIndex
CREATE INDEX "dziennik_zdarzen_utworzono_idx" ON "dziennik_zdarzen"("utworzono" DESC);

-- CreateIndex
CREATE INDEX "dziennik_zdarzen_wykonawca_id_idx" ON "dziennik_zdarzen"("wykonawca_id");

-- CreateIndex
CREATE INDEX "dziennik_zdarzen_typ_obiektu_obiekt_id_idx" ON "dziennik_zdarzen"("typ_obiektu", "obiekt_id");

-- CreateIndex
CREATE UNIQUE INDEX "pomiary_ciala_uzytkownik_id_data_pomiaru_key" ON "pomiary_ciala"("uzytkownik_id", "data_pomiaru");

-- CreateIndex
CREATE UNIQUE INDEX "sprzet_nazwa_key" ON "sprzet"("nazwa");

-- CreateIndex
CREATE UNIQUE INDEX "partie_miesni_nazwa_key" ON "partie_miesni"("nazwa");

-- CreateIndex
CREATE INDEX "partie_miesni_nadrzedna_id_idx" ON "partie_miesni"("nadrzedna_id");

-- CreateIndex
CREATE UNIQUE INDEX "cwiczenia_slug_key" ON "cwiczenia"("slug");

-- CreateIndex
CREATE INDEX "cwiczenia_status_idx" ON "cwiczenia"("status");

-- CreateIndex
CREATE INDEX "cwiczenia_sprzet_id_idx" ON "cwiczenia"("sprzet_id");

-- CreateIndex
CREATE INDEX "cwiczenia_autor_id_status_idx" ON "cwiczenia"("autor_id", "status");

-- CreateIndex
CREATE INDEX "cwiczenia_nazwa_szukaj_idx" ON "cwiczenia"("nazwa_szukaj");

-- CreateIndex
CREATE INDEX "cwiczenia_partie_partia_id_idx" ON "cwiczenia_partie"("partia_id");

-- CreateIndex
CREATE INDEX "plany_wlasciciel_id_status_idx" ON "plany"("wlasciciel_id", "status");

-- CreateIndex
CREATE INDEX "plany_szablon_status_idx" ON "plany"("szablon", "status");

-- CreateIndex
CREATE INDEX "plany_plan_zrodlowy_id_idx" ON "plany"("plan_zrodlowy_id");

-- CreateIndex
CREATE INDEX "realizacje_planow_uzytkownik_id_aktywna_idx" ON "realizacje_planow"("uzytkownik_id", "aktywna");

-- CreateIndex
CREATE INDEX "realizacje_planow_plan_id_idx" ON "realizacje_planow"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "dni_planu_plan_id_kolejnosc_key" ON "dni_planu"("plan_id", "kolejnosc");

-- CreateIndex
CREATE INDEX "cwiczenia_planu_cwiczenie_id_idx" ON "cwiczenia_planu"("cwiczenie_id");

-- CreateIndex
CREATE UNIQUE INDEX "cwiczenia_planu_dzien_planu_id_kolejnosc_key" ON "cwiczenia_planu"("dzien_planu_id", "kolejnosc");

-- CreateIndex
CREATE UNIQUE INDEX "cele_cwiczen_tygodni_cwiczenie_planu_id_tydzien_key" ON "cele_cwiczen_tygodni"("cwiczenie_planu_id", "tydzien");

-- CreateIndex
CREATE UNIQUE INDEX "cele_realizacji_realizacja_id_cwiczenie_planu_id_key" ON "cele_realizacji"("realizacja_id", "cwiczenie_planu_id");

-- CreateIndex
CREATE INDEX "treningi_uzytkownik_id_rozpoczeto_idx" ON "treningi"("uzytkownik_id", "rozpoczeto" DESC);

-- CreateIndex
CREATE INDEX "treningi_uzytkownik_id_status_idx" ON "treningi"("uzytkownik_id", "status");

-- CreateIndex
CREATE INDEX "treningi_realizacja_id_idx" ON "treningi"("realizacja_id");

-- CreateIndex
CREATE INDEX "treningi_dzien_planu_id_idx" ON "treningi"("dzien_planu_id");

-- CreateIndex
CREATE INDEX "cwiczenia_treningu_cwiczenie_id_idx" ON "cwiczenia_treningu"("cwiczenie_id");

-- CreateIndex
CREATE INDEX "cwiczenia_treningu_cwiczenie_planu_id_idx" ON "cwiczenia_treningu"("cwiczenie_planu_id");

-- CreateIndex
CREATE UNIQUE INDEX "cwiczenia_treningu_trening_id_kolejnosc_key" ON "cwiczenia_treningu"("trening_id", "kolejnosc");

-- CreateIndex
CREATE UNIQUE INDEX "serie_cwiczenie_treningu_id_numer_key" ON "serie"("cwiczenie_treningu_id", "numer");

-- CreateIndex
CREATE INDEX "rekordy_uzytkownik_id_cwiczenie_id_typ_idx" ON "rekordy"("uzytkownik_id", "cwiczenie_id", "typ");

-- CreateIndex
CREATE INDEX "rekordy_uzytkownik_id_ustanowiono_idx" ON "rekordy"("uzytkownik_id", "ustanowiono" DESC);

-- CreateIndex
CREATE INDEX "rekordy_seria_id_idx" ON "rekordy"("seria_id");

-- CreateIndex
CREATE UNIQUE INDEX "rekordy_uzytkownik_id_cwiczenie_id_typ_seria_id_key" ON "rekordy"("uzytkownik_id", "cwiczenie_id", "typ", "seria_id");

-- CreateIndex
CREATE INDEX "mutacje_klienta_utworzono_idx" ON "mutacje_klienta"("utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "mutacje_klienta_uzytkownik_id_client_mutation_id_key" ON "mutacje_klienta"("uzytkownik_id", "client_mutation_id");

-- AddForeignKey
ALTER TABLE "tokeny_autoryzacji" ADD CONSTRAINT "tokeny_autoryzacji_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dziennik_zdarzen" ADD CONSTRAINT "dziennik_zdarzen_wykonawca_id_fkey" FOREIGN KEY ("wykonawca_id") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pomiary_ciala" ADD CONSTRAINT "pomiary_ciala_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partie_miesni" ADD CONSTRAINT "partie_miesni_nadrzedna_id_fkey" FOREIGN KEY ("nadrzedna_id") REFERENCES "partie_miesni"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia" ADD CONSTRAINT "cwiczenia_sprzet_id_fkey" FOREIGN KEY ("sprzet_id") REFERENCES "sprzet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia" ADD CONSTRAINT "cwiczenia_grupa_dominujaca_id_fkey" FOREIGN KEY ("grupa_dominujaca_id") REFERENCES "partie_miesni"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia" ADD CONSTRAINT "cwiczenia_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia" ADD CONSTRAINT "cwiczenia_zatwierdzil_id_fkey" FOREIGN KEY ("zatwierdzil_id") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_partie" ADD CONSTRAINT "cwiczenia_partie_cwiczenie_id_fkey" FOREIGN KEY ("cwiczenie_id") REFERENCES "cwiczenia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_partie" ADD CONSTRAINT "cwiczenia_partie_partia_id_fkey" FOREIGN KEY ("partia_id") REFERENCES "partie_miesni"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plany" ADD CONSTRAINT "plany_wlasciciel_id_fkey" FOREIGN KEY ("wlasciciel_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plany" ADD CONSTRAINT "plany_plan_zrodlowy_id_fkey" FOREIGN KEY ("plan_zrodlowy_id") REFERENCES "plany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "realizacje_planow" ADD CONSTRAINT "realizacje_planow_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "realizacje_planow" ADD CONSTRAINT "realizacje_planow_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dni_planu" ADD CONSTRAINT "dni_planu_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plany"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_planu" ADD CONSTRAINT "cwiczenia_planu_dzien_planu_id_fkey" FOREIGN KEY ("dzien_planu_id") REFERENCES "dni_planu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_planu" ADD CONSTRAINT "cwiczenia_planu_cwiczenie_id_fkey" FOREIGN KEY ("cwiczenie_id") REFERENCES "cwiczenia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cele_cwiczen_tygodni" ADD CONSTRAINT "cele_cwiczen_tygodni_cwiczenie_planu_id_fkey" FOREIGN KEY ("cwiczenie_planu_id") REFERENCES "cwiczenia_planu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cele_realizacji" ADD CONSTRAINT "cele_realizacji_realizacja_id_fkey" FOREIGN KEY ("realizacja_id") REFERENCES "realizacje_planow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cele_realizacji" ADD CONSTRAINT "cele_realizacji_cwiczenie_planu_id_fkey" FOREIGN KEY ("cwiczenie_planu_id") REFERENCES "cwiczenia_planu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cele_realizacji" ADD CONSTRAINT "cele_realizacji_zrodlowy_trening_id_fkey" FOREIGN KEY ("zrodlowy_trening_id") REFERENCES "treningi"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treningi" ADD CONSTRAINT "treningi_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treningi" ADD CONSTRAINT "treningi_realizacja_id_fkey" FOREIGN KEY ("realizacja_id") REFERENCES "realizacje_planow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treningi" ADD CONSTRAINT "treningi_dzien_planu_id_fkey" FOREIGN KEY ("dzien_planu_id") REFERENCES "dni_planu"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_treningu" ADD CONSTRAINT "cwiczenia_treningu_trening_id_fkey" FOREIGN KEY ("trening_id") REFERENCES "treningi"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_treningu" ADD CONSTRAINT "cwiczenia_treningu_cwiczenie_id_fkey" FOREIGN KEY ("cwiczenie_id") REFERENCES "cwiczenia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cwiczenia_treningu" ADD CONSTRAINT "cwiczenia_treningu_cwiczenie_planu_id_fkey" FOREIGN KEY ("cwiczenie_planu_id") REFERENCES "cwiczenia_planu"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "serie" ADD CONSTRAINT "serie_cwiczenie_treningu_id_fkey" FOREIGN KEY ("cwiczenie_treningu_id") REFERENCES "cwiczenia_treningu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rekordy" ADD CONSTRAINT "rekordy_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rekordy" ADD CONSTRAINT "rekordy_cwiczenie_id_fkey" FOREIGN KEY ("cwiczenie_id") REFERENCES "cwiczenia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rekordy" ADD CONSTRAINT "rekordy_seria_id_fkey" FOREIGN KEY ("seria_id") REFERENCES "serie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mutacje_klienta" ADD CONSTRAINT "mutacje_klienta_uzytkownik_id_fkey" FOREIGN KEY ("uzytkownik_id") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

