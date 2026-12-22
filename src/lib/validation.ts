/** Wspólne schematy walidacji (klient + serwer). */
import { z } from "zod";
import "./zod-pl";
import { parseDecimal } from "./format";

const decimal = (opts: { min?: number; max?: number; gt?: number; msg?: string } = {}) => {
  let n = z.number({ message: "Podaj poprawną liczbę" });
  if (opts.gt !== undefined) n = n.gt(opts.gt, opts.msg ?? `Wartość musi być większa niż ${opts.gt}`);
  if (opts.min !== undefined) n = n.min(opts.min, opts.msg ?? `Minimalna wartość to ${opts.min}`);
  if (opts.max !== undefined) n = n.max(opts.max, opts.msg ?? `Maksymalna wartość to ${opts.max}`);
  return z.preprocess((v) => (typeof v === "string" ? (parseDecimal(v) ?? Number.NaN) : v), n);
};
const nullableDecimal = (opts: Parameters<typeof decimal>[0] = {}) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), decimal(opts).nullable());
const int = (min: number, max: number, label = "Wartość") =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
    z
      .number({ message: `${label}: podaj liczbę całkowitą` })
      .int(`${label}: podaj liczbę całkowitą`)
      .min(min, `${label}: minimum ${min}`)
      .max(max, `${label}: maksimum ${max}`),
  );
const nullableInt = (min: number, max: number, label?: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), int(min, max, label).nullable());

export const uuid = z.uuid({ message: "Niepoprawny identyfikator" });

// ───────── Konta ─────────
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Adres e-mail jest za długi")
  .pipe(z.email({ message: "Podaj poprawny adres e-mail" }));
export const passwordSchema = z
  .string()
  .min(8, "Hasło musi mieć co najmniej 8 znaków")
  .max(128, "Hasło może mieć maksymalnie 128 znaków");
export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Nazwa musi mieć co najmniej 2 znaki")
  .max(60, "Nazwa może mieć maksymalnie 60 znaków");

export const loginSchema = z.object({
  email: emailSchema,
  haslo: z.string().min(1, "Podaj hasło").max(128),
  zapamietaj: z.boolean().optional().default(false),
});

export const registerSchema = z
  .object({
    nazwa: displayNameSchema,
    email: emailSchema,
    haslo: passwordSchema,
    haslo2: z.string(),
  })
  .strict()
  .refine((d) => d.haslo === d.haslo2, { message: "Hasła nie są takie same", path: ["haslo2"] });

export const forgotSchema = z.object({ email: emailSchema });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const resetSchema = z
  .object({ token: z.string().min(20).max(200), haslo: passwordSchema, haslo2: z.string() })
  .refine((d) => d.haslo === d.haslo2, { message: "Hasła nie są takie same", path: ["haslo2"] });

export const profileSchema = z
  .object({
    nazwa_wyswietlana: displayNameSchema.optional(),
    cel_tygodniowy: int(1, 14, "Cel tygodniowy").optional(),
    strefa_czasowa: z
      .string()
      .max(64)
      .refine((tz) => {
        try {
          new Intl.DateTimeFormat("pl-PL", { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, "Nieznana strefa czasowa")
      .optional(),
    przerwa_domyslna_s: int(0, 1800, "Domyślna przerwa").optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({ obecne: z.string().min(1, "Podaj obecne hasło"), haslo: passwordSchema, haslo2: z.string() })
  .refine((d) => d.haslo === d.haslo2, { message: "Hasła nie są takie same", path: ["haslo2"] });

// ───────── Słowniki / ćwiczenia ─────────
export const typPomiaru = z.enum(["ciezar_powtorzenia", "powtorzenia", "czas"]);
export const poziom = z.enum(["poczatkujacy", "sredni", "zaawansowany"]);
export const celPlanu = z.enum(["sila", "hipertrofia", "ogolna"]);
export const trybObciazenia = z.enum(["calkowity", "para", "masa_ciala"]);

export const mediaUrlSchema = z.preprocess(
  (v) => (v === "" ? null : v),
  z
    .url({ message: "Podaj poprawny adres URL", protocol: /^https$/, hostname: z.regexes.domain })
    .max(500)
    .refine((u) => {
      try {
        const h = new URL(u).hostname;
        return (
          !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(h) &&
          !h.endsWith(".local")
        );
      } catch {
        return false;
      }
    }, "Dozwolone są tylko publiczne adresy https://")
    .nullable()
    .optional(),
);

export const exerciseProposalSchema = z
  .object({
    nazwa: z.string().trim().min(3, "Nazwa musi mieć co najmniej 3 znaki").max(80, "Nazwa jest za długa"),
    sprzet_id: int(1, 100000, "Sprzęt"),
    partie_glowne: z.array(int(1, 100000)).min(1, "Wybierz co najmniej jedną partię główną").max(6),
    partie_pomocnicze: z.array(int(1, 100000)).max(10).default([]),
    poziom,
    typ_pomiaru: typPomiaru,
    tryb_obciazenia: trybObciazenia.default("calkowity"),
    jednostronne: z.boolean().default(false),
    technika: z.string().trim().max(3000, "Opis techniki jest za długi").optional().nullable(),
    media_url: mediaUrlSchema,
  })
  .strict();

export const exerciseAdminSchema = exerciseProposalSchema
  .extend({
    status: z.enum(["szkic", "oczekuje", "opublikowane", "ukryte"]).optional(),
    grupa_dominujaca_id: nullableInt(1, 100000).optional(),
  })
  .strict();

export const decisionSchema = z.discriminatedUnion("decyzja", [
  z.object({ decyzja: z.literal("akceptuj") }),
  z.object({
    decyzja: z.literal("odrzuc"),
    powod: z.string().trim().min(3, "Podaj powód odrzucenia").max(500),
  }),
]);

// ───────── Plany ─────────
export const weekOverrideSchema = z.object({
  tydzien: int(1, 52, "Tydzień"),
  docelowe_serie: nullableInt(1, 20, "Serie"),
  docelowe_powtorzenia: nullableInt(1, 100, "Powtórzenia"),
  docelowy_ciezar_kg: nullableDecimal({ min: 0, max: 1000 }),
  procent_1rm: nullableDecimal({ gt: 0, max: 120 }),
  docelowy_czas_s: nullableInt(1, 7200, "Czas"),
  przerwa_s: nullableInt(0, 1800, "Przerwa"),
});

export const planExerciseSchema = z.object({
  id: uuid.optional(),
  cwiczenie_id: uuid,
  docelowe_serie: int(1, 20, "Serie"),
  docelowe_powtorzenia: nullableInt(1, 100, "Powtórzenia"),
  docelowy_ciezar_kg: nullableDecimal({ min: 0, max: 1000 }),
  procent_1rm: nullableDecimal({ gt: 0, max: 120 }),
  docelowy_czas_s: nullableInt(1, 7200, "Czas"),
  przerwa_s: int(0, 1800, "Przerwa"),
  tygodnie: z.array(weekOverrideSchema).max(52).default([]),
});

export const planDaySchema = z.object({
  id: uuid.optional(),
  nazwa: z.string().trim().min(1, "Podaj nazwę dnia").max(60, "Nazwa dnia jest za długa"),
  cwiczenia: z.array(planExerciseSchema).max(30, "Maksymalnie 30 ćwiczeń w dniu"),
});

export const planSchema = z
  .object({
    wersja: z.number().int().optional(),
    nazwa: z
      .string()
      .trim()
      .min(2, "Nazwa planu musi mieć co najmniej 2 znaki")
      .max(80, "Nazwa planu jest za długa"),
    opis: z.string().trim().max(500, "Opis jest za długi").nullable().optional(),
    cel: celPlanu,
    poziom,
    liczba_tygodni: int(1, 52, "Liczba tygodni"),
    krok_progresji_kg: nullableDecimal({ gt: 0, max: 50 }),
    szacowany_czas_min: nullableInt(5, 600, "Szacowany czas"),
    status: z.enum(["szkic", "opublikowany"]).default("opublikowany"),
    dni: z.array(planDaySchema).max(14, "Maksymalnie 14 dni"),
  })
  .strict();
export type PlanInput = z.infer<typeof planSchema>;

export const addToPlanSchema = z.object({
  plan_id: uuid,
  dzien_id: uuid,
  cwiczenie_id: uuid,
  docelowe_serie: int(1, 20, "Serie"),
  docelowe_powtorzenia: nullableInt(1, 100, "Powtórzenia"),
  docelowy_ciezar_kg: nullableDecimal({ min: 0, max: 1000 }),
  docelowy_czas_s: nullableInt(1, 7200, "Czas"),
  przerwa_s: int(0, 1800, "Przerwa"),
});

// ───────── Pomiary ─────────
export const measurementSchema = z
  .object({
    data_pomiaru: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę"),
    masa_kg: decimal({ gt: 0, max: 499, msg: "Masa musi być w zakresie 0–499 kg" }),
    tkanka_tluszczowa_proc: nullableDecimal({ min: 0, max: 100, msg: "Zakres 0–100%" }),
  })
  .strict();

// ───────── Trening / synchronizacja ─────────
const iso = z.iso.datetime({ offset: true, message: "Niepoprawna data" });
export const typSerii = z.enum(["rozgrzewkowa", "robocza"]);

export const setValuesSchema = z.object({
  typ: typSerii.optional(),
  ciezar_kg: nullableDecimal({ min: 0, max: 1000 }).optional(),
  powtorzenia: nullableInt(0, 500, "Powtórzenia").optional(),
  czas_s: nullableInt(1, 7200, "Czas").optional(),
  rpe: z
    .preprocess(
      (v) => (v === "" || v === undefined ? null : v),
      decimal({ min: 1, max: 10, msg: "RPE w zakresie 1–10" })
        .refine((n) => Number.isInteger(n * 2), "RPE w krokach co 0,5")
        .nullable(),
    )
    .optional(),
  wykonano: iso.nullable().optional(),
});

export const newSetSchema = z.object({
  id: uuid,
  numer: int(1, 50, "Numer serii"),
  typ: typSerii,
  ciezar_kg: nullableDecimal({ min: 0, max: 1000 }),
  powtorzenia: nullableInt(0, 500, "Powtórzenia"),
  czas_s: nullableInt(1, 7200, "Czas"),
  rpe: nullableDecimal({ min: 1, max: 10 }).optional(),
  wykonano: iso.nullable().optional(),
});

export const snapshotSchema = z.object({
  nazwa_cwiczenia: z.string().max(80),
  typ_pomiaru: typPomiaru,
  tryb_obciazenia: trybObciazenia,
  cel_serie: nullableInt(0, 20),
  cel_powtorzenia: nullableInt(1, 100),
  cel_czas_s: nullableInt(1, 7200),
  cel_ciezar_kg: nullableDecimal({ min: 0, max: 1000 }),
  cel_procent_1rm: nullableDecimal({ gt: 0, max: 120 }),
  cel_przerwa_s: nullableInt(0, 1800),
  podstawa_ciezaru: z.string().max(120).nullable(),
});

export const newWorkoutExerciseSchema = z.object({
  id: uuid,
  cwiczenie_id: uuid,
  cwiczenie_planu_id: uuid.nullable(),
  kolejnosc: int(1, 60, "Kolejność"),
  notatka: z.string().max(1000).nullable().optional(),
  migawka: snapshotSchema,
  serie: z.array(newSetSchema).max(30),
});

const m = <T extends string, D extends z.ZodType>(typ: T, dane: D) =>
  z.object({
    client_mutation_id: uuid,
    typ: z.literal(typ),
    czas: iso,
    baza_wersja: z.number().int().nullable().optional(),
    dane,
  });

export const mutationSchema = z.discriminatedUnion("typ", [
  m(
    "trening.start",
    z.object({
      id: uuid,
      tytul: z.string().trim().min(1).max(80),
      realizacja_id: uuid.nullable(),
      dzien_planu_id: uuid.nullable(),
      rozpoczeto: iso,
      notatki: z.string().max(2000).nullable().optional(),
      cwiczenia: z.array(newWorkoutExerciseSchema).max(40),
    }),
  ),
  m(
    "trening.aktualizuj",
    z.object({
      id: uuid,
      tytul: z.string().trim().min(1).max(80).optional(),
      notatki: z.string().max(2000).nullable().optional(),
    }),
  ),
  m("trening.zakoncz", z.object({ id: uuid, zakonczono: iso })),
  m("trening.przerwij", z.object({ id: uuid, zakonczono: iso })),
  m("trening.anuluj", z.object({ id: uuid })),
  m("cwiczenie.dodaj", newWorkoutExerciseSchema.extend({ trening_id: uuid })),
  m("cwiczenie.usun", z.object({ id: uuid })),
  m("cwiczenie.kolejnosc", z.object({ trening_id: uuid, kolejnosc: z.array(uuid).min(1).max(60) })),
  m("cwiczenie.notatka", z.object({ id: uuid, notatka: z.string().max(1000).nullable() })),
  m("seria.dodaj", newSetSchema.extend({ cwiczenie_treningu_id: uuid })),
  m("seria.zmien", setValuesSchema.extend({ id: uuid })),
  m("seria.usun", z.object({ id: uuid })),
]);
export type Mutation = z.infer<typeof mutationSchema>;
export type MutationType = Mutation["typ"];

export const syncRequestSchema = z.object({
  wersja_protokolu: z.literal(1),
  mutacje: z.array(z.unknown()).min(1).max(50),
});

// ───────── Admin ─────────
export const adminUserSchema = z
  .object({
    nazwa_wyswietlana: displayNameSchema,
    email: emailSchema,
    rola: z.enum(["uzytkownik", "admin"]),
    status: z.enum(["aktywne", "zablokowane", "niepotwierdzone"]),
    cel_tygodniowy: int(1, 14, "Cel tygodniowy").optional(),
    haslo: passwordSchema.optional(),
  })
  .strict();
export const adminUserUpdateSchema = adminUserSchema.partial().omit({ haslo: true }).strict();
