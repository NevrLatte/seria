"use client";

import Link from "next/link";
import { Logo } from "@/components/ui";

/** Nagłówek ekranów publicznych na telefonie (logo + hasło marki). */
export function MobileBrand({ sub, big = true }: { sub?: string; big?: boolean }) {
  return (
    <div className="lg:hidden mb-8">
      <Logo size={26} className="mb-8" />
      {big && (
        <p className="h-display text-[52px] leading-[0.92]">
          Każda seria
          <br />
          się <span className="text-lime">liczy.</span>
        </p>
      )}
      {sub && <p className="text-ink/85 mt-3 text-[16px]">{sub}</p>}
    </div>
  );
}

export function AuthTabs({ active }: { active: "login" | "register" }) {
  const cls = (on: boolean) =>
    `flex-1 h-11 inline-flex items-center justify-center rounded-[9px] text-[15px] font-semibold transition-colors ${on ? "bg-raised text-ink" : "text-muted hover:text-ink"}`;
  return (
    <nav
      aria-label="Logowanie lub rejestracja"
      className="hidden lg:flex gap-1 p-1 rounded-[12px] border border-line mb-7"
    >
      <Link
        href="/logowanie"
        className={cls(active === "login")}
        aria-current={active === "login" ? "page" : undefined}
      >
        Logowanie
      </Link>
      <Link
        href="/rejestracja"
        className={cls(active === "register")}
        aria-current={active === "register" ? "page" : undefined}
      >
        Rejestracja
      </Link>
    </nav>
  );
}

export function AuthTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[26px] font-bold">{title}</h1>
      {sub && <p className="text-muted mt-1.5 text-[15px]">{sub}</p>}
    </div>
  );
}
