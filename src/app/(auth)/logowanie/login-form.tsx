"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { Banner, Button, Checkbox, Input } from "@/components/ui";
import { useSession } from "@/components/providers/session";
import { api, ApiClientError } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { loginSchema } from "@/lib/validation";
import type { SessionUser } from "@/components/providers/session";
import { AuthTabs, AuthTitle, MobileBrand } from "../auth-ui";

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/logowanie") ? n : "/pulpit";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { setUser, state, user } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const form = useZodForm(loginSchema, { defaultValues: { email: "", haslo: "", zapamietaj: false } });
  const { register, handleSubmit, control, formState } = form;

  useEffect(() => {
    if (state === "ok" && user) router.replace(next);
  }, [state, user, next, router]);

  const onSubmit = handleSubmit(async (d) => {
    setError(null);
    setUnverified(null);
    try {
      const res = await api.post<{ user: SessionUser }>("/api/auth/login", d);
      setUser(res.user);
      router.replace(next);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "niepotwierdzone") setUnverified(d.email);
      setError(applyServerErrors(form, e));
    }
  });

  return (
    <>
      <MobileBrand sub="Zaloguj się, aby kontynuować trening." />
      <AuthTabs active="login" />
      <div className="hidden lg:block">
        <AuthTitle title="Witaj ponownie" sub="Zaloguj się, aby kontynuować trening." />
      </div>
      {params.get("haslo") === "zmienione" && (
        <div className="mb-5">
          <Banner tone="lime" icon="check">
            Hasło zostało zmienione. Zaloguj się nowym hasłem.
          </Banner>
        </div>
      )}
      {params.get("konto") === "usuniete" && (
        <div className="mb-5">
          <Banner tone="neutral" icon="info">
            Konto i wszystkie powiązane dane zostały usunięte.
          </Banner>
        </div>
      )}
      <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 lg:flex-none">
        <div className="space-y-5">
          {error && (
            <Banner tone="red" icon="alert">
              {error}
              {unverified && (
                <button
                  type="button"
                  className="block mt-1.5 underline font-semibold"
                  disabled={resent}
                  onClick={async () => {
                    await api
                      .post("/api/auth/resend-verification", { email: unverified })
                      .catch(() => undefined);
                    setResent(true);
                  }}
                >
                  {resent ? "Wysłano nowy link – sprawdź skrzynkę" : "Wyślij link ponownie"}
                </button>
              )}
            </Banner>
          )}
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
            autoComplete="current-password"
            placeholder="••••••••"
            error={formState.errors.haslo?.message}
            {...register("haslo")}
          />
          <div className="flex items-center justify-between gap-3">
            <Controller
              control={control}
              name="zapamietaj"
              render={({ field }) => (
                <Checkbox
                  label={
                    <>
                      Zapamiętaj<span className="hidden sm:inline"> mnie</span>
                    </>
                  }
                  checked={!!field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Link href="/reset-hasla" className="text-lime text-[14px] hover:underline">
              Nie pamiętasz hasła?
            </Link>
          </div>
        </div>
        <div className="mt-auto pt-8 lg:mt-7 lg:pt-0">
          <Button
            type="submit"
            size="lg"
            loading={formState.isSubmitting}
            className="w-full lg:w-auto lg:h-12 lg:text-[15px]"
          >
            Zaloguj się
          </Button>
          <p className="hidden lg:block text-center text-faint text-[13px] mt-7">
            Konto administratora loguje się tym samym formularzem — uprawnienia nadaje rola.
          </p>
          <p className="lg:hidden text-center text-muted mt-6">
            Nie masz konta?{" "}
            <Link href="/rejestracja" className="text-lime font-semibold">
              Zarejestruj się
            </Link>
          </p>
        </div>
      </form>
    </>
  );
}
