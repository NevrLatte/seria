import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  measurementSchema,
  mediaUrlSchema,
  mutationSchema,
  planSchema,
  registerSchema,
} from "@/lib/validation";

describe("Walidacja (wspólna dla klienta i serwera)", () => {
  it("rejestracja wymaga zgodnych haseł i poprawnego e-maila", () => {
    expect(
      registerSchema.safeParse({
        nazwa: "Jan",
        email: "jan@przyklad.pl",
        haslo: "Bezpieczne1!",
        haslo2: "Bezpieczne1!",
      }).success,
    ).toBe(true);
    expect(
      registerSchema.safeParse({ nazwa: "Jan", email: "zly", haslo: "Bezpieczne1!", haslo2: "Bezpieczne1!" })
        .success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({
        nazwa: "Jan",
        email: "jan@przyklad.pl",
        haslo: "Bezpieczne1!",
        haslo2: "inne",
      }).success,
    ).toBe(false);
    expect(changePasswordSchema.safeParse({ obecne: "x", haslo: "krotkie", haslo2: "krotkie" }).success).toBe(
      false,
    );
  });
  it("pomiar: masa > 0, przecinek dziesiętny, tkanka tłuszczowa opcjonalna", () => {
    expect(
      measurementSchema.parse({ data_pomiaru: "2026-11-01", masa_kg: "78,4", tkanka_tluszczowa_proc: "" }),
    ).toEqual({ data_pomiaru: "2026-11-01", masa_kg: 78.4, tkanka_tluszczowa_proc: null });
    expect(
      measurementSchema.safeParse({ data_pomiaru: "2026-11-01", masa_kg: 0, tkanka_tluszczowa_proc: null })
        .success,
    ).toBe(false);
    expect(
      measurementSchema.safeParse({
        data_pomiaru: "2026-11-01",
        masa_kg: 80,
        tkanka_tluszczowa_proc: null,
        uzytkownik_id: "x",
      }).success,
    ).toBe(false);
  });
  it("adres multimediów: tylko publiczne https", () => {
    expect(mediaUrlSchema.safeParse("https://przyklad.pl/film.mp4").success).toBe(true);
    expect(mediaUrlSchema.safeParse("http://przyklad.pl/film.mp4").success).toBe(false);
    expect(mediaUrlSchema.safeParse("https://192.168.0.10/x").success).toBe(false);
    expect(mediaUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });
  it("mutacje synchronizacji: znany typ, UUID i RPE w krokach co 0,5", () => {
    const base = {
      client_mutation_id: "6f1c2a3b-1d2e-4f50-8a9b-0c1d2e3f4a5b",
      czas: "2026-11-01T10:00:00.000Z",
    };
    const id = "7f1c2a3b-1d2e-4f50-8a9b-0c1d2e3f4a5b";
    expect(mutationSchema.safeParse({ ...base, typ: "seria.zmien", dane: { id, rpe: 8.5 } }).success).toBe(
      true,
    );
    expect(mutationSchema.safeParse({ ...base, typ: "seria.zmien", dane: { id, rpe: 8.3 } }).success).toBe(
      false,
    );
    expect(mutationSchema.safeParse({ ...base, typ: "nieznana", dane: {} }).success).toBe(false);
    expect(mutationSchema.safeParse({ ...base, typ: "seria.usun", dane: { id: "1" } }).success).toBe(false);
  });
  it("plan wymaga nazwy i co najmniej jednego dnia", () => {
    expect(planSchema.safeParse({ nazwa: "", liczba_tygodni: 4, dni: [] }).success).toBe(false);
  });
});
