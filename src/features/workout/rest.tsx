"use client";

/** Licznik przerwy: karta (desktop) i przycisk w dolnym pasku z arkuszem opcji (telefon). */
import { useState } from "react";
import { Button, Icon, Modal, cx } from "@/components/ui";
import { formatMmSs } from "@/lib/format";
import type { useRest } from "./hooks";

type Rest = ReturnType<typeof useRest>;

export function RestCard({ rest }: { rest: Rest }) {
  if (!rest.rest) return null;
  const pct = rest.rest.dlugosc ? Math.min(1, rest.left / rest.rest.dlugosc) : 0;
  const R = 26;
  const C = 2 * Math.PI * R;
  return (
    <section
      className={cx(
        "hidden lg:flex items-center gap-5 rounded-[16px] border px-5 py-4",
        rest.justFinished ? "border-lime bg-lime-soft" : "border-lime/25 bg-lime-soft/50",
      )}
      aria-label="Przerwa"
    >
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={R} fill="none" stroke="var(--color-line-strong)" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          stroke="var(--color-lime)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <div className="flex-1" aria-live="polite">
        <p className="text-muted text-[13px]">{rest.justFinished ? "Koniec przerwy" : "Przerwa"}</p>
        <p className="num text-[34px] leading-none">
          {rest.justFinished ? "Czas na serię!" : formatMmSs(rest.left)}
        </p>
      </div>
      {!rest.justFinished && (
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => rest.adjust(-15)}>
            −15 s
          </Button>
          <Button variant="secondary" onClick={() => rest.adjust(15)}>
            +15 s
          </Button>
          <Button variant="secondary" onClick={() => rest.skip()}>
            Pomiń
          </Button>
        </div>
      )}
    </section>
  );
}

export function RestPill({ rest }: { rest: Rest }) {
  const [open, setOpen] = useState(false);
  const active = !!rest.rest;
  return (
    <>
      <button
        type="button"
        onClick={() => active && setOpen(true)}
        aria-label={active ? `Przerwa ${formatMmSs(rest.left)} – opcje` : "Brak przerwy"}
        className={cx(
          "h-14 px-4 rounded-[14px] border inline-flex items-center gap-3 shrink-0",
          active ? "border-lime/30 bg-lime-soft/70 text-lime" : "border-line bg-card text-muted",
        )}
      >
        <Icon name="timer" size={22} />
        <span className="text-left">
          <span className="block text-[12px] text-muted leading-none">
            {rest.justFinished ? "Koniec!" : "Przerwa"}
          </span>
          <span className="num block text-[22px] leading-tight text-ink" aria-live="polite">
            {active ? formatMmSs(rest.left) : "—"}
          </span>
        </span>
      </button>
      <Modal open={open && active} onClose={() => setOpen(false)} title="Przerwa" sheet size="sm">
        <p className="num text-[56px] text-center leading-none my-4">{formatMmSs(rest.left)}</p>
        <div className="grid grid-cols-3 gap-2.5">
          <Button variant="secondary" size="lg" onClick={() => rest.adjust(-15)}>
            −15 s
          </Button>
          <Button variant="secondary" size="lg" onClick={() => rest.adjust(15)}>
            +15 s
          </Button>
          <Button
            size="lg"
            onClick={() => {
              void rest.skip();
              setOpen(false);
            }}
          >
            Pomiń
          </Button>
        </div>
      </Modal>
    </>
  );
}
