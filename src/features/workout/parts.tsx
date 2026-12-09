"use client";

/** Drobne elementy ekranu treningu: metryka, pozycja menu, lista ćwiczeń, pole notatki. */
import { useEffect, useState } from "react";
import { Icon, Textarea, cx } from "@/components/ui";
import { formatLoad, plural } from "@/lib/format";
import type { LocalWorkout } from "@/lib/offline/db";
import { exProgress } from "./exercise-utils";

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[12px] text-muted">{label}</p>
      <p className="num text-[26px] leading-tight whitespace-nowrap">{value}</p>
    </div>
  );
}

export function MenuItem({
  icon,
  label,
  onClick,
  danger,
  disabled,
  className,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <li className={className}>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cx(
          "w-full flex items-center gap-3 h-12 px-3 rounded-[10px] hover:bg-raised text-left disabled:opacity-40",
          danger && "text-red",
        )}
      >
        <Icon name={icon} size={20} className={danger ? undefined : "text-muted"} />
        {label}
      </button>
    </li>
  );
}

export function ExerciseList({
  w,
  current,
  onSelect,
}: {
  w: LocalWorkout;
  current: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ol className="flex flex-col gap-1">
      {w.cwiczenia.map((c, i) => {
        const p = exProgress(c);
        const active = c.id === current;
        const weight =
          c.migawka.typ_pomiaru === "ciezar_powtorzenia"
            ? Math.max(0, ...c.serie.map((s) => s.ciezar_kg ?? 0))
            : null;
        return (
          <li key={c.id}>
            <button
              type="button"
              aria-current={active ? "step" : undefined}
              onClick={() => onSelect(c.id)}
              className={cx(
                "w-full flex items-center gap-3 px-3 py-3 rounded-[12px] text-left border",
                active ? "bg-raised border-line-strong" : "border-transparent hover:bg-raised/60",
              )}
            >
              <span
                className={cx(
                  "w-7 h-7 rounded-full inline-flex items-center justify-center text-[12px] font-bold shrink-0",
                  p.all
                    ? "bg-lime text-lime-ink"
                    : active
                      ? "border-2 border-lime text-lime"
                      : "border-2 border-line-strong text-muted",
                )}
              >
                {p.all ? <Icon name="check" size={16} strokeWidth={2.8} /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-[15px] truncate">{c.migawka.nazwa_cwiczenia}</span>
                <span className="block text-muted text-[13px]">
                  {p.done} / {p.total} {plural(p.total, "serii", "serii", "serii")}
                  {weight ? ` · ${formatLoad(weight, c.migawka.tryb_obciazenia)}` : ""}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function NoteField({
  label,
  value,
  placeholder,
  onSave,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onSave: (v: string) => void;
}) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <Textarea
      label={label}
      value={v}
      maxLength={1000}
      placeholder={placeholder}
      rows={2}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v !== value) onSave(v.trim());
      }}
    />
  );
}
