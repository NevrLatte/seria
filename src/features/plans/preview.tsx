"use client";

import { useState } from "react";
import { cx } from "@/components/ui";
import { formatLoad, formatSeconds } from "@/lib/format";
import type { PlanDTO } from "@/lib/types";

type PEx = PlanDTO["dni"][number]["cwiczenia"][number];

/** Cel ćwiczenia planu w danym tygodniu (z uwzględnieniem modyfikacji tygodniowych). */
export function planExerciseText(c: PEx, week: number, withLoad = false) {
  const o = c.tygodnie.find((t) => t.tydzien === week);
  const serie = o?.docelowe_serie ?? c.docelowe_serie;
  const reps = o?.docelowe_powtorzenia ?? c.docelowe_powtorzenia;
  const time = o?.docelowy_czas_s ?? c.docelowy_czas_s;
  const kg = o?.docelowy_ciezar_kg ?? c.docelowy_ciezar_kg;
  const pct = o?.procent_1rm ?? c.procent_1rm;
  let s =
    c.cwiczenie.typ_pomiaru === "czas" ? `${serie} × ${formatSeconds(time)}` : `${serie} × ${reps ?? "—"}`;
  if (withLoad && c.cwiczenie.typ_pomiaru === "ciezar_powtorzenia") {
    if (pct) s += ` · ${String(pct).replace(".", ",")}% 1RM`;
    else if (kg !== null) s += ` · ${formatLoad(kg, c.cwiczenie.tryb_obciazenia)}`;
  }
  return s;
}

export function hasWeekOverrides(p: PlanDTO) {
  return p.dni.some((d) => d.cwiczenia.some((c) => c.tygodnie.length > 0));
}

export function PlanDaysPreview({
  plan,
  withLoad = false,
  columns = true,
}: {
  plan: PlanDTO;
  withLoad?: boolean;
  columns?: boolean;
}) {
  const [week, setWeek] = useState(1);
  const periodized = hasWeekOverrides(plan);
  return (
    <div>
      {periodized && (
        <div className="flex items-center gap-2 mb-4 scroll-x" role="group" aria-label="Tydzień podglądu">
          <span className="text-muted text-[13px] shrink-0">Tydzień</span>
          {Array.from({ length: plan.liczba_tygodni }, (_, i) => i + 1).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={w === week}
              onClick={() => setWeek(w)}
              className={cx(
                "w-9 h-9 rounded-[10px] text-[14px] font-semibold shrink-0",
                w === week ? "bg-lime text-lime-ink" : "bg-raised text-muted hover:text-ink",
              )}
            >
              {w}
            </button>
          ))}
        </div>
      )}
      <div
        className={cx(
          "grid gap-3",
          columns &&
            (plan.dni.length >= 4
              ? "md:grid-cols-2 xl:grid-cols-4"
              : plan.dni.length === 3
                ? "md:grid-cols-3"
                : "md:grid-cols-2"),
        )}
      >
        {plan.dni.map((d) => (
          <section key={d.id} className="rounded-[14px] bg-raised p-4" aria-label={d.nazwa}>
            <h3 className="font-semibold text-[15px] pb-2.5 border-b border-line-strong/60">{d.nazwa}</h3>
            <ul>
              {d.cwiczenia.map((c) => (
                <li
                  key={c.id}
                  className="flex justify-between gap-3 py-2.5 border-b border-line-strong/40 last:border-0 text-[13px]"
                >
                  <span className="min-w-0">{c.cwiczenie.nazwa}</span>
                  <span className="text-muted whitespace-nowrap">{planExerciseText(c, week, withLoad)}</span>
                </li>
              ))}
              {d.cwiczenia.length === 0 && <li className="text-muted text-[13px] py-2.5">Brak ćwiczeń</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
