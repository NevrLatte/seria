"use client";

import Link from "next/link";
import { useState } from "react";
import { Banner, Button, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { forgotSchema } from "@/lib/validation";
import { AuthTitle, MobileBrand } from "../auth-ui";

export default function ForgotPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(forgotSchema, { defaultValues: { email: "" } });
  const onSubmit = form.handleSubmit(async (d) => {
    setError(null);
    try {
      const r = await api.post<{ message: string }>("/api/auth/forgot-password", d);
      setDone(r.message);
    } catch (e) {
      setError(applyServerErrors(form, e));
    }
  });
  return (
    <>
      <MobileBrand big={false} />
      <AuthTitle
        title="Nie pamiętasz hasła?"
        sub="Podaj adres e-mail konta – wyślemy link do ustawienia nowego hasła (ważny 60 minut)."
      />
      {done ? (
        <Banner tone="lime" icon="check">
          {done}
        </Banner>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {error && (
            <Banner tone="red" icon="alert">
              {error}
            </Banner>
          )}
          <Input
            label="E-mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="ty@przyklad.pl"
            error={form.formState.errors.email?.message}
            {...form.register("email")}
          />
          <Button type="submit" size="lg" block loading={form.formState.isSubmitting}>
            Wyślij link
          </Button>
        </form>
      )}
      <Link href="/logowanie" className="mt-6 text-lime font-semibold text-[14px]">
        ← Wróć do logowania
      </Link>
    </>
  );
}
