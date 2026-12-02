"use client";

/** Pola formularzy z etykietą, podpowiedzią i błędem: input, textarea, select, checkbox. */
import clsx from "clsx";
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Icon } from "./icon";

export function FieldWrap({
  label,
  error,
  hint,
  id,
  children,
  className,
}: {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
  id: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-[13px] text-red">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[12px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    label?: ReactNode;
    error?: string;
    hint?: ReactNode;
    wrapClass?: string;
  }
>(function Input({ label, error, hint, id, className, wrapClass, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} id={fid} className={wrapClass}>
      <input
        ref={ref}
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-err` : undefined}
        className={clsx("field text-[15px]", className)}
        {...rest}
      />
    </FieldWrap>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & {
    label?: ReactNode;
    error?: string;
    hint?: ReactNode;
    wrapClass?: string;
  }
>(function Textarea({ label, error, hint, id, className, wrapClass, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} id={fid} className={wrapClass}>
      <textarea
        ref={ref}
        id={fid}
        aria-invalid={error ? true : undefined}
        className={clsx("field py-3 min-h-[80px] text-[15px] resize-y", className)}
        {...rest}
      />
    </FieldWrap>
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & {
    label?: ReactNode;
    error?: string;
    hint?: ReactNode;
    wrapClass?: string;
  }
>(function Select({ label, error, hint, id, className, wrapClass, children, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} id={fid} className={wrapClass}>
      <div className="relative">
        <select
          ref={ref}
          id={fid}
          aria-invalid={error ? true : undefined}
          className={clsx(
            "field appearance-none pr-10 text-[15px] font-semibold bg-field cursor-pointer",
            className,
          )}
          {...rest}
        >
          {children}
        </select>
        <Icon
          name="chevron-down"
          size={18}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        />
      </div>
    </FieldWrap>
  );
});

export function Checkbox({
  label,
  checked,
  onChange,
  id,
  disabled,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
  disabled?: boolean;
}) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <label htmlFor={fid} className="inline-flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
      <span className="relative inline-flex">
        <input
          id={fid}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          className={clsx(
            "w-[22px] h-[22px] rounded-[6px] border-2 inline-flex items-center justify-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-lime peer-focus-visible:outline-offset-2",
            checked ? "bg-lime border-lime text-lime-ink" : "border-line-strong bg-field",
          )}
        >
          {checked && <Icon name="check" size={14} strokeWidth={3} />}
        </span>
      </span>
      <span className="text-[14px] text-ink/90">{label}</span>
    </label>
  );
}
