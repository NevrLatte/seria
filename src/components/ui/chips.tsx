"use client";

/** Etykiety, filtry, przełączniki segmentowe i zakładki. */
import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ChipTone = "neutral" | "lime" | "orange" | "red" | "olive" | "outline" | "blue";
const chipTone: Record<ChipTone, string> = {
  neutral: "bg-chip text-ink/90",
  lime: "bg-lime-soft text-lime",
  olive: "bg-lime-deep text-lime",
  orange: "bg-orange-soft text-orange",
  red: "bg-red-soft text-red",
  outline: "border border-line-strong text-ink/90",
  blue: "bg-[#13263b] text-blue",
};
export function Chip({
  tone = "neutral",
  children,
  className,
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 h-[24px] text-[12px] font-semibold whitespace-nowrap",
        chipTone[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function FilterPill({
  active,
  children,
  onClick,
  className,
  ...rest
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "h-10 px-4 rounded-full text-[14px] font-medium whitespace-nowrap transition-colors shrink-0",
        active ? "bg-pill text-lime-ink" : "border border-line-strong text-ink/90 hover:bg-raised",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx("flex gap-1 rounded-[14px] border border-line bg-card p-1", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex-1 h-10 rounded-[10px] text-[14px] font-medium px-3 whitespace-nowrap transition-colors",
            value === o.value ? "bg-pill text-lime-ink" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: string; badge?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-line scroll-x">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={clsx(
            "h-12 px-4 text-[15px] font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors inline-flex items-center gap-2",
            value === t.value ? "border-lime text-ink" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {t.label}
          {t.badge}
        </button>
      ))}
    </div>
  );
}
