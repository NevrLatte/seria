"use client";

import Link from "next/link";
import { useState } from "react";
import { Banner, Button, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { registerSchema } from "@/lib/validation";
import { AuthTabs, AuthTitle, MobileBrand } from "../auth-ui";

export default function RegisterPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(registerSchema, { defaultValues: { nazwa: "", email: "", haslo: "", haslo2: "" } });
  const { register, handleSubmit, formState } = form;
  const onSubmit = handleSubmit(async (d) => {
    setError(null);
    try {
      const r = await api.post<{ message: string }>("/api/auth/register", d);
      setDone(r.message);
    } catch (e) {
      setError(applyServerErrors(form, e));
    }
  });
  return (
    <>
      <MobileBrand big={false} />
      <AuthTabs active="register" />
      <AuthTitle title="Załóż konto" sub="Plany, dziennik treningów i wykresy postępu w jednym miejscu." />
      {done ? (
        <div className="space-y-5">
          <Banner tone="lime" icon="check">
            {done}
          </Banner>
          <p className="text-muted text-[14px]">
            Link aktywacyjny jest ważny 24 godziny. Jeśli wiadomość nie dotarła, sprawdź folder spam lub
            spróbuj zalogować się – pokażemy opcję ponownego wysłania.
          </p>
          <Link href="/logowanie" className="text-lime font-semibold">
            Przejdź do logowania →
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {error && (
            <Banner tone="red" icon="alert">
              {error}
            </Banner>
          )}
          <Input
            label="Imię lub pseudonim"
            autoComplete="nickname"
            placeholder="np. Ola"
            error={formState.errors.nazwa?.message}
            {...register("nazwa")}
          />
          <Input
            label="E-mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="ty@przyklad.pl"
            error={formState.errors.email?.message}
            {...register("email")}
          />
          <Input
            label="Hasło"
            type="password"
            autoComplete="new-password"
            hint="Co najmniej 8 znaków."
            error={formState.errors.haslo?.message}
            {...register("haslo")}
          />
          <Input
            label="Powtórz hasło"
            type="password"
            autoComplete="new-password"
            error={formState.errors.haslo2?.message}
            {...register("haslo2")}
          />
          <Button type="submit" size="lg" block loading={formState.isSubmitting}>
            Utwórz konto
          </Button>
          <p className="text-center text-muted text-[14px]">
            Masz już konto?{" "}
            <Link href="/logowanie" className="text-lime font-semibold">
              Zaloguj się
            </Link>
          </p>
        </form>
      )}
    </>
  );
}
