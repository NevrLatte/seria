"use client";

/** Tabela nadpisań ćwiczenia na poszczególne tygodnie planu (np. periodyzacja falowa). */
import type { EdExercise, WeekRow } from "./editor-model";

interface Props {
  ex: EdExercise;
  weeks: number;
  onChange: (rows: WeekRow[]) => void;
}

function WeekInput(props: {
  label: string;
  value: string;
  placeholder: string;
  decimal?: boolean;
  text?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <input
      aria-label={props.label}
      className="field !min-h-10 !h-10 text-center"
      inputMode={props.text ? undefined : props.decimal ? "decimal" : "numeric"}
      placeholder={props.placeholder}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

export function WeeksTable({ ex, weeks, onChange }: Props) {
  const isTime = ex.cw.typ_pomiaru === "czas";
  const isLoad = ex.cw.typ_pomiaru === "ciezar_powtorzenia";
  const isPct = isLoad && ex.mode === "pct";

  const row = (w: number): WeekRow =>
    ex.tygodnie.find((t) => t.tydzien === w) ?? {
      tydzien: w,
      serie: "",
      powt: "",
      kg: "",
      pct: "",
      czas: "",
    };

  /** Zmienia jeden tydzień; tydzień bez żadnej wartości jest usuwany z listy. */
  const update = (w: number, patch: Partial<WeekRow>) => {
    const r = { ...row(w), ...patch };
    const others = ex.tygodnie.filter((t) => t.tydzien !== w);
    const empty = !r.serie && !r.powt && !r.kg && !r.pct && !r.czas;
    onChange(empty ? others : [...others, r].sort((a, b) => a.tydzien - b.tydzien));
  };

  const baseLoad = isLoad ? ` · ${isPct ? `${ex.pct || "—"}% 1RM` : `${ex.kg || "—"} kg`}` : "";

  return (
    <div>
      <p className="text-muted text-[14px] mb-4">
        Puste pole = wartość bazowa ({ex.serie} × {isTime ? ex.czas : ex.powt}
        {baseLoad}). Uzupełnij tylko tygodnie, które mają się różnić (np. periodyzacja falowa).
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-[14px] min-w-[420px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.08em] text-muted">
              <th className="text-left py-2">Tydzień</th>
              <th className="py-2">Serie</th>
              <th className="py-2">{isTime ? "Czas" : "Powt."}</th>
              {isLoad && <th className="py-2">{isPct ? "% 1RM" : "kg"}</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: weeks }, (_, i) => i + 1).map((w) => {
              const r = row(w);
              return (
                <tr key={w} className="border-t border-line">
                  <td className="py-1.5 font-semibold">{w}</td>
                  <td className="py-1.5 px-1">
                    <WeekInput
                      label={`Tydzień ${w}: serie`}
                      placeholder={ex.serie}
                      value={r.serie}
                      onChange={(v) => update(w, { serie: v })}
                    />
                  </td>
                  <td className="py-1.5 px-1">
                    {isTime ? (
                      <WeekInput
                        text
                        label={`Tydzień ${w}: czas`}
                        placeholder={ex.czas}
                        value={r.czas}
                        onChange={(v) => update(w, { czas: v })}
                      />
                    ) : (
                      <WeekInput
                        label={`Tydzień ${w}: powtórzenia`}
                        placeholder={ex.powt}
                        value={r.powt}
                        onChange={(v) => update(w, { powt: v })}
                      />
                    )}
                  </td>
                  {isLoad && (
                    <td className="py-1.5 px-1">
                      {isPct ? (
                        <WeekInput
                          decimal
                          label={`Tydzień ${w}: procent 1RM`}
                          placeholder={ex.pct}
                          value={r.pct}
                          onChange={(v) => update(w, { pct: v })}
                        />
                      ) : (
                        <WeekInput
                          decimal
                          label={`Tydzień ${w}: ciężar`}
                          placeholder={ex.kg}
                          value={r.kg}
                          onChange={(v) => update(w, { kg: v })}
                        />
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
