/** Wspólne schematy walidacji (klient + serwer). */
import { z } from "zod";
import "./zod-pl";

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
