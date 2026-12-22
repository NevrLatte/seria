"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUser } from "@/components/providers/session";
import { Button, Chip, Icon, Skeleton, cx, useToast } from "@/components/ui";
import { useLocalDb } from "@/features/workout/hooks";
import { getActive, startWorkout, type NewExercise } from "@/features/workout/store";
import { api, errorMessage } from "@/lib/api";
import {
  formatDurationMin,
  formatFullDateTime,
  formatMonthYear,
  formatTons,
  STATUS_TRENINGU_LABEL,
} from "@/lib/format";
import { doneSetsText } from "@/lib/target";
import { dayKey, fromDayKey } from "@/lib/time";
import type { HistoryCalendar, WorkoutDTO } from "@/lib/types";

export type WorkoutDetail = WorkoutDTO & {
  statystyki: { czas_ms: number; objetosc: number; serie: number; serie_robocze: number; cwiczenia: number };
  rekordy: { seria_id: string; typ: string }[];
};

export function useWorkoutDetail(id: string | null) {
  return useQuery({
    queryKey: ["workout", id],
    enabled: !!id,
    queryFn: ({ signal }) =>
      api.get<{ trening: WorkoutDetail }>(`/api/workouts/${id}`, signal).then((r) => r.trening),
  });
}

/** Odświeżenie wszystkiego, co zależy od historii (po edycji / usunięciu treningu). */
export function useInvalidateHistory() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [["history"], ["workout"], ["dashboard"], ["progress"], ["exercise"], ["pakiet"]].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    );
}

/** Ćwiczenia z historycznego treningu jako punkt startowy nowego treningu dowolnego. */
export function repeatExercises(w: WorkoutDTO): NewExercise[] {
  return w.cwiczenia
    .filter((c) => c.serie.some((s) => s.wykonano))
    .map((c) => {
      const done = c.serie.filter((s) => s.wykonano);
      const work = done.filter((s) => s.typ === "robocza");
      const typ = c.migawka.typ_pomiaru as NewExercise["typ_pomiaru"];
      return {
        cwiczenie_id: c.cwiczenie_id,
        cwiczenie_planu_id: null,
        nazwa: c.migawka.nazwa_cwiczenia,
        slug: c.slug,
        typ_pomiaru: typ,
        tryb_obciazenia: c.migawka.tryb_obciazenia as NewExercise["tryb_obciazenia"],
        jednostronne: c.jednostronne,
        cel: {
          serie: work.length || done.length,
          powtorzenia: work[0]?.powtorzenia ?? null,
          czas_s: work[0]?.czas_s ?? null,
          ciezar_kg: work[0]?.ciezar_kg ?? null,
          procent_1rm: null,
          przerwa_s: c.migawka.cel_przerwa_s,
          podstawa: null,
        },
        serie: done.map((s) => ({
          typ: s.typ as "robocza" | "rozgrzewkowa",
          ciezar_kg: s.ciezar_kg,
          powtorzenia: s.powtorzenia,
          czas_s: s.czas_s,
        })),
      };
    });
}

export function RepeatButton({
  w,
  block,
  size,
}: {
  w: WorkoutDTO;
  block?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const db = useLocalDb();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      if (await getActive(db)) {
        toast("Masz trwający trening – dokończ go albo przerwij, zanim zaczniesz kolejny.", "error");
        router.push("/trening");
        return;
      }
      await startWorkout(db, {
        tytul: w.tytul,
        nazwa_planu: null,
        realizacja_id: null,
        dzien_planu_id: null,
        cwiczenia: repeatExercises(w),
      });
      router.push("/trening");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size={size} block={block} loading={busy} onClick={run} icon="refresh">
      Powtórz trening
    </Button>
  );
}

/** Lista ćwiczeń treningu z wykonanymi seriami w skrócie (jak w makiecie historii). */
export function WorkoutExerciseLines({ w }: { w: WorkoutDetail }) {
  const prSets = new Set(w.rekordy.map((r) => r.seria_id));
  const list = w.cwiczenia.filter((c) => c.serie.some((s) => s.wykonano));
  if (!list.length) return <p className="text-muted text-[14px] py-3">Brak wykonanych serii.</p>;
  return (
    <ul className="divide-y divide-line">
      {list.map((c) => {
        const pr = c.serie.some((s) => prSets.has(s.id));
        return (
          <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="min-w-0 flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[15px]">{c.migawka.nazwa_cwiczenia}</span>
              {pr && <Chip tone="orange">Nowy rekord</Chip>}
            </span>
            <span className="text-muted text-[14px] whitespace-nowrap">
              {doneSetsText(c.serie, c.migawka.typ_pomiaru, c.migawka.tryb_obciazenia)}
            </span>
            {c.notatka && <p className="basis-full text-[13px] text-muted italic">„{c.notatka}”</p>}
          </li>
        );
      })}
    </ul>
  );
}

export function WorkoutHead({ w, actions }: { w: WorkoutDetail; actions?: React.ReactNode }) {
  const user = useUser();
  const st = w.statystyki;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted text-[13px]">{formatFullDateTime(w.rozpoczeto, user.strefa_czasowa)}</p>
          <h2 className="text-[22px] font-bold mt-0.5 flex items-center gap-2 flex-wrap">
            {w.tytul}
            {w.status === "przerwany" && <Chip tone="orange">{STATUS_TRENINGU_LABEL[w.status]}</Chip>}
          </h2>
          {w.nazwa_planu && (
            <p className="text-muted text-[13px] mt-0.5">
              {w.nazwa_planu}
              {w.tydzien_realizacji ? ` · tydzień ${w.tydzien_realizacji}` : ""}
            </p>
          )}
        </div>
        {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
      </div>
      <dl className="flex gap-8 mt-3 pb-3 border-b border-line">
        <Stat label="Czas" value={formatDurationMin(st.czas_ms)} />
        <Stat label="Objętość" value={formatTons(st.objetosc)} />
        <Stat label="Serie" value={String(st.serie)} />
      </dl>
      {w.notatki && <p className="mt-3 text-[14px] text-muted whitespace-pre-line">{w.notatki}</p>}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted text-[12px] font-medium">{label}</dt>
      <dd className="font-display text-[28px] leading-none mt-1 num">{value}</dd>
    </div>
  );
}

export function WorkoutDetailSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Ładowanie treningu">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-10 w-72" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

// ───────── Kalendarz miesiąca ─────────

const WD = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

export function monthKeyOf(d: Date | string, tz: string) {
  return dayKey(d, tz).slice(0, 7);
}
export function shiftMonth(key: string, n: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function useCalendar(month: string) {
  return useQuery({
    queryKey: ["history", "calendar", month],
    queryFn: ({ signal }) => api.get<HistoryCalendar>(`/api/history/calendar?miesiac=${month}`, signal),
  });
}

export function MonthCalendar({
  month,
  onMonth,
  selected,
  onSelect,
  footer = true,
}: {
  month: string;
  onMonth: (m: string) => void;
  selected: string | null;
  onSelect: (day: string | null) => void;
  footer?: boolean;
}) {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const cal = useCalendar(month);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = dayKey(new Date(), tz);
  const active = new Set(cal.data?.dni ?? []);
  const label = formatMonthYear(fromDayKey(`${month}-15`, tz), tz);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onMonth(shiftMonth(month, -1))}
          aria-label="Poprzedni miesiąc"
          className="w-11 h-11 rounded-[12px] bg-raised inline-flex items-center justify-center text-muted hover:text-ink"
        >
          <Icon name="chevron-left" size={18} />
        </button>
        <h2 className="font-semibold text-[16px]" aria-live="polite">
          {label}
        </h2>
        <button
          type="button"
          onClick={() => onMonth(shiftMonth(month, 1))}
          aria-label="Następny miesiąc"
          className="w-11 h-11 rounded-[12px] bg-raised inline-flex items-center justify-center text-muted hover:text-ink"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
      <div
        className="grid grid-cols-7 gap-1 mt-4 text-center"
        role="grid"
        aria-label={`Kalendarz treningów – ${label}`}
      >
        {WD.map((d) => (
          <div key={d} className="text-[11px] text-muted font-medium pb-2" role="columnheader">
            {d}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`l${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = `${month}-${String(i + 1).padStart(2, "0")}`;
          const has = active.has(key);
          const sel = selected === key;
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              aria-selected={sel}
              aria-label={`${i + 1}${has ? ", trening" : ""}${key === today ? ", dziś" : ""}`}
              onClick={() => onSelect(sel ? null : key)}
              className={cx(
                "aspect-square max-h-10 mx-auto w-full max-w-10 rounded-[10px] text-[14px] num inline-flex items-center justify-center transition-colors",
                has ? "bg-lime text-lime-ink font-bold" : "text-ink hover:bg-raised",
                key === today && !has && "ring-2 ring-ink/80",
                sel && "outline-2 outline-offset-2 outline-lime",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {footer && (
        <dl className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-line">
          <div>
            <dt className="text-muted text-[12px] font-medium">Treningi w miesiącu</dt>
            <dd className="font-display text-[28px] leading-none mt-1 num">
              {cal.data ? cal.data.treningi : "…"}
            </dd>
          </div>
          <div>
            <dt className="text-muted text-[12px] font-medium">Łączny czas</dt>
            <dd className="font-display text-[28px] leading-none mt-1 num">
              {cal.data ? hm(cal.data.czas_ms) : "…"}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

function hm(ms: number) {
  const t = Math.round(ms / 60000);
  const h = Math.floor(t / 60);
  return h ? `${h} h ${t % 60} min` : `${t} min`;
}
