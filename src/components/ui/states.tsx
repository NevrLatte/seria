"use client";

/** Stany ekranu: ładowanie, pusto, błąd oraz baner z komunikatem. */
import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} aria-hidden="true" />;
}

export function LoadingBlock({ rows = 3, label = "Ładowanie…" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({
  icon = "info",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center text-center py-10 px-4">
      <span className="w-12 h-12 rounded-full bg-raised text-muted inline-flex items-center justify-center mb-4">
        <Icon name={icon} size={22} />
      </span>
      <p className="font-semibold text-[16px]">{title}</p>
      {children && <div className="text-muted text-[14px] mt-1.5 max-w-sm">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const msg = offline
    ? "Jesteś offline, a tych danych nie ma jeszcze na urządzeniu."
    : error instanceof Error
      ? error.message
      : "Nie udało się pobrać danych.";
  return (
    <div role="alert" className="card p-6 flex flex-col items-center text-center">
      <span className="w-12 h-12 rounded-full bg-red-soft text-red inline-flex items-center justify-center mb-3">
        <Icon name={offline ? "wifi-off" : "alert"} size={22} />
      </span>
      <p className="font-semibold">{offline ? "Brak połączenia" : "Coś poszło nie tak"}</p>
      <p className="text-muted text-[14px] mt-1">{msg}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" icon="refresh" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      )}
    </div>
  );
}

export function Banner({
  tone = "neutral",
  icon,
  children,
  action,
}: {
  tone?: "neutral" | "orange" | "red" | "lime";
  icon?: IconName;
  children: ReactNode;
  action?: ReactNode;
}) {
  const t = {
    neutral: "bg-raised border-line text-ink",
    orange: "bg-orange-soft border-orange/30 text-orange",
    red: "bg-red-soft border-red/30 text-red",
    lime: "bg-lime-soft border-lime/25 text-lime",
  }[tone];
  return (
    <div
      className={clsx("flex items-start gap-3 rounded-[12px] border px-4 py-3 text-[14px]", t)}
      role="status"
    >
      {icon && <Icon name={icon} size={18} className="mt-0.5 shrink-0" />}
      <div className="flex-1 min-w-0">{children}</div>
      {action}
    </div>
  );
}
