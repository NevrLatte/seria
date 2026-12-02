"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Banner, Button, Input, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { AuthTitle, MobileBrand } from "../auth-ui";

export function VerifyView() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [msg, setMsg] = useState(token ? "" : "Brak tokenu w linku.");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    api
      .post<{ message: string }>("/api/auth/verify", { token })
      .then((r) => {
        setState("ok");
        setMsg(r.message);
      })
      .catch((e) => {
        setState("error");
        setMsg(errorMessage(e));
      });
  }, [token]);
  return (
    <>
      <MobileBrand big={false} />
      <AuthTitle title="Potwierdzenie adresu e-mail" />
      {state === "working" && (
        <p className="flex items-center gap-3 text-muted" role="status">
          <Spinner /> Sprawdzamy link…
        </p>
      )}
      {state === "ok" && (
        <div className="space-y-6">
          <Banner tone="lime" icon="check">
            {msg}
          </Banner>
          <Link
            href="/logowanie"
            className="inline-flex items-center h-12 px-5 rounded-[12px] bg-lime text-lime-ink font-semibold"
          >
            Zaloguj się
          </Link>
        </div>
      )}
      {state === "error" && (
        <div className="space-y-5">
          <Banner tone="red" icon="alert">
            {msg}
          </Banner>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await api
                .post<{ message: string }>("/api/auth/resend-verification", { email })
                .catch((err) => ({ message: errorMessage(err) }));
              setSent(r.message);
            }}
          >
            <Input
              label="Wyślij nowy link na adres"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ty@przyklad.pl"
              required
            />
            <Button type="submit" variant="secondary">
              Wyślij ponownie
            </Button>
            {sent && <p className="text-muted text-[14px]">{sent}</p>}
          </form>
        </div>
      )}
    </>
  );
}
