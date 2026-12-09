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

export const poziom = z.enum(["poczatkujacy", "sredni", "zaawansowany"]);
export const celPlanu = z.enum(["sila", "hipertrofia", "ogolna"]);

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
