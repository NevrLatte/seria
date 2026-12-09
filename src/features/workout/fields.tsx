"use client";

import { useEffect, useRef, useState } from "react";
import { cx, Icon } from "@/components/ui";
import { formatMmSs, formatNumber, parseDecimal, parseMmSs } from "@/lib/format";

/**
 * Pole liczbowe z zatwierdzaniem przy opuszczeniu / Enter.
 * kind: "kg" (przecinek dozwolony), "int", "time" (m:ss lub sekundy), "rpe" (krok 0,5).
 * factor: dla pary hantli pokazujemy ciężar jednej hantli (wartość zapisana = 2 × pokazana).
 */
export function NumField({
  value,
  onCommit,
  kind,
  label,
  factor = 1,
  step,
  min = 0,
  max,
  stepper = false,
  placeholder = "—",
  invalid,
  className,
  disabled,
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  kind: "kg" | "int" | "time" | "rpe";
  label: string;
  factor?: number;
  step?: number;
  min?: number;
  max?: number;
  stepper?: boolean;
  placeholder?: string;
  invalid?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  const shown = value === null ? null : value / factor;
  const fmt = (v: number | null) =>
    v === null ? "" : kind === "time" ? formatMmSs(v) : formatNumber(v, 2).replace(/\s/g, "");
  const [text, setText] = useState(fmt(shown));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const parse = (t: string): number | null | "bad" => {
    if (!t.trim()) return null;
    const n = kind === "time" ? parseMmSs(t) : parseDecimal(t);
    if (n === null || n < min || (max !== undefined && n > max)) return "bad";
    if (kind === "int" && !Number.isInteger(n)) return "bad";
    if (kind === "rpe" && !Number.isInteger(n * 2)) return "bad";
    return n;
  };
  const commit = (t: string) => {
    const p = parse(t);
    if (p === "bad") {
      setText(fmt(shown));
      return;
    }
    const total = p === null ? null : Math.round(p * factor * 100) / 100;
    if (total !== value) onCommit(total);
    setText(fmt(p));
  };
  const bump = (dir: 1 | -1) => {
    const s = step ?? (kind === "kg" ? 2.5 : kind === "time" ? 5 : kind === "rpe" ? 0.5 : 1);
    const base = shown ?? 0;
    let n = Math.round((base + dir * s) * 100) / 100;
    if (n < min) n = min;
    if (max !== undefined && n > max) n = max;
    onCommit(Math.round(n * factor * 100) / 100);
  };

  const input = (
    <input
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      inputMode={kind === "int" ? "numeric" : kind === "time" ? "text" : "decimal"}
      enterKeyHint="done"
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onBlur={(e) => {
        focused.current = false;
        commit(e.currentTarget.value);
      }}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
        if (e.key === "Escape") {
          setText(fmt(shown));
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={cx(
        "num w-full min-w-0 bg-transparent text-center text-[19px] outline-none placeholder:text-faint",
        stepper ? "h-full" : "h-12 rounded-[10px] border border-line bg-field focus:border-lime",
        invalid && !stepper && "border-red",
        className,
      )}
    />
  );
  if (!stepper) return input;
  return (
    <div
      className={cx(
        "flex items-center h-[60px] rounded-[14px] border bg-field",
        invalid ? "border-red" : "border-line focus-within:border-lime",
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => bump(-1)}
        aria-label={`${label}: mniej`}
        className="w-8 h-full inline-flex items-center justify-center text-muted active:text-ink shrink-0"
      >
        <Icon name="minus" size={18} />
      </button>
      {input}
      <button
        type="button"
        disabled={disabled}
        onClick={() => bump(1)}
        aria-label={`${label}: więcej`}
        className="w-8 h-full inline-flex items-center justify-center text-muted active:text-ink shrink-0"
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

export function CheckButton({
  done,
  onToggle,
  label,
  size = 48,
}: {
  done: boolean;
  onToggle: () => void;
  label: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      style={{ width: size, height: size }}
      className={cx(
        "rounded-[12px] inline-flex items-center justify-center shrink-0 transition-colors",
        done ? "bg-lime text-lime-ink" : "border-2 border-line-strong hover:border-muted text-transparent",
      )}
    >
      <Icon name="check" size={22} strokeWidth={2.6} />
    </button>
  );
}
