"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Banner, Button, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { resetSchema } from "@/lib/validation";
import { AuthTitle, MobileBrand } from "../auth-ui";

export function NewPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(resetSchema, { defaultValues: { token, haslo: "", haslo2: "" } });
  const onSubmit = form.handleSubmit(async (d) => {
    setError(null);
    try {
      await api.post("/api/auth/reset-password", d);
      router.replace("/logowanie?haslo=zmienione");
    } catch (e) {
      setError(applyServerErrors(form, e));
    }
  });
  return (
    <>
      <MobileBrand big={false} />
      <AuthTitle title="Ustaw nowe hasło" sub="Po zmianie hasła wylogujemy wszystkie urządzenia." />
      {!token ? (
        <Banner tone="red" icon="alert">
          Brak tokenu w linku. Otwórz link z wiadomości e-mail lub{" "}
          <Link href="/reset-hasla" className="underline font-semibold">
            poproś o nowy
          </Link>
          .
        </Banner>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {error && (
            <Banner tone="red" icon="alert">
              {error}{" "}
              <Link href="/reset-hasla" className="underline font-semibold">
                Wyślij nowy link
              </Link>
            </Banner>
          )}
          <input type="hidden" {...form.register("token")} />
          <Input
            label="Nowe hasło"
            type="password"
            autoComplete="new-password"
            hint="Co najmniej 8 znaków."
            error={form.formState.errors.haslo?.message}
            {...form.register("haslo")}
          />
          <Input
            label="Powtórz hasło"
            type="password"
            autoComplete="new-password"
            error={form.formState.errors.haslo2?.message}
            {...form.register("haslo2")}
          />
          <Button type="submit" size="lg" block loading={form.formState.isSubmitting}>
            Zapisz hasło
          </Button>
        </form>
      )}
    </>
  );
}
