"use client";

/** Karty, nagłówek strony i awatar. */
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";

export function Card({
  children,
  className,
  as: As = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={clsx("card", className)} {...rest}>
      {children}
    </As>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone,
  href,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "orange" | "lime";
  href?: string;
  className?: string;
}) {
  const inner = (
    <>
      <p className="text-[13px] text-muted">{label}</p>
      <p className={clsx("num text-[40px] leading-[1.05] mt-2", tone === "orange" && "text-orange")}>
        {value}
      </p>
      {sub && (
        <div className={clsx("mt-2 text-[13px] leading-snug", tone === "lime" ? "text-lime" : "text-muted")}>
          {sub}
        </div>
      )}
    </>
  );
  const cls = clsx("card p-5 block min-w-0", href && "hover:border-line-strong transition-colors", className);
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 mb-6 lg:mb-7">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <h1 className="h-display text-[38px] lg:text-[44px] break-words">{title}</h1>
        {sub && <p className="text-muted mt-2 text-[15px]">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </header>
  );
}

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const ini = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
  return (
    <span
      className={clsx(
        "inline-flex items-center justify-center rounded-full bg-lime-deep text-lime font-bold shrink-0",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {ini}
    </span>
  );
}
