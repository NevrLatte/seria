"use client";

/** Jeden wiersz ćwiczenia w dniu planu: kolejność, nazwa, cele (serie, powtórzenia/czas, ciężar, przerwa). */
import { IconButton, cx } from "@/components/ui";
import type { EdExercise } from "./editor-model";

/** Siatka kolumn wiersza na desktopie – wspólna z nagłówkiem tabeli w edytorze. */
export const ROW_GRID = "md:grid-cols-[28px_minmax(0,1fr)_56px_64px_96px_72px_36px]";

interface Props {
  ex: EdExercise;
  isFirst: boolean;
  isLast: boolean;
  onChange: (patch: Partial<EdExercise>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onOpenWeeks: () => void;
}

export function ExerciseRow({ ex, isFirst, isLast, onChange, onMove, onRemove, onOpenWeeks }: Props) {
  const name = ex.cw.nazwa;
  const removeButton = <IconButton icon="x" label={`Usuń ${name}`} size={36} onClick={onRemove} />;

  return (
    <li
      className={cx(
        "grid grid-cols-[28px_minmax(0,1fr)_40px] gap-2 items-center py-2.5 border-b border-line",
        ROW_GRID,
      )}
    >
      <span className="flex flex-col items-center text-faint">
        <IconButton
          icon="chevron-up"
          label={`Przesuń ${name} wyżej`}
          size={24}
          disabled={isFirst}
          onClick={() => onMove(-1)}
        />
        <IconButton
          icon="chevron-down"
          label={`Przesuń ${name} niżej`}
          size={24}
          disabled={isLast}
          onClick={() => onMove(1)}
        />
      </span>

      <span className="min-w-0">
        <span className="block font-semibold text-[15px] leading-snug line-clamp-2">{name}</span>
        <span className="flex flex-wrap gap-x-3 text-[12px]">
          {ex.cw.typ_pomiaru === "ciezar_powtorzenia" && (
            <button
              type="button"
              className="text-muted hover:text-ink underline-offset-2 hover:underline"
              onClick={() => onChange({ mode: ex.mode === "kg" ? "pct" : "kg" })}
            >
              {ex.mode === "kg" ? "kg → % 1RM" : "% 1RM → kg"}
            </button>
          )}
          <button
            type="button"
            className={cx(
              "hover:underline underline-offset-2",
              ex.tygodnie.length ? "text-lime" : "text-muted hover:text-ink",
            )}
            onClick={onOpenWeeks}
          >
            Tygodnie{ex.tygodnie.length ? ` (${ex.tygodnie.length})` : ""}
          </button>
        </span>
      </span>

      {/* telefon: przycisk usuwania w pierwszym rzędzie, pola pod spodem */}
      <span className="md:hidden flex justify-end">{removeButton}</span>
      <div className="col-span-3 md:col-span-4 grid grid-cols-4 md:contents gap-2">
        <TargetFields ex={ex} onChange={onChange} />
      </div>
      <span className="hidden md:flex justify-center">{removeButton}</span>
    </li>
  );
}

/** Cztery pola celu: serie, powtórzenia albo czas, ciężar albo % 1RM, przerwa. */
function TargetFields({ ex, onChange }: Pick<Props, "ex" | "onChange">) {
  const isTime = ex.cw.typ_pomiaru === "czas";
  const isLoad = ex.cw.typ_pomiaru === "ciezar_powtorzenia";
  const tryb = ex.cw.tryb_obciazenia;

  let load;
  if (isTime) {
    load = <Cell label="Ciężar" value="—" disabled onChange={() => undefined} />;
  } else if (isLoad && ex.mode === "pct") {
    load = (
      <Cell label="% 1RM" value={ex.pct} onChange={(v) => onChange({ pct: v })} mode="decimal" suffix="%" />
    );
  } else {
    load = (
      <Cell
        label={tryb === "para" ? "kg (1 hantla)" : "Ciężar"}
        prefix={tryb === "para" ? "2 ×" : tryb === "masa_ciala" ? "+" : undefined}
        value={ex.kg}
        placeholder={tryb === "masa_ciala" ? "0" : "—"}
        onChange={(v) => onChange({ kg: v })}
        mode="decimal"
      />
    );
  }

  return (
    <>
      <Cell label="Serie" value={ex.serie} onChange={(v) => onChange({ serie: v })} mode="numeric" />
      {isTime ? (
        <Cell label="Czas" value={ex.czas} onChange={(v) => onChange({ czas: v })} placeholder="0:45" />
      ) : (
        <Cell label="Powt." value={ex.powt} onChange={(v) => onChange({ powt: v })} mode="numeric" />
      )}
      {load}
      <Cell
        label="Przerwa"
        value={ex.przerwa}
        onChange={(v) => onChange({ przerwa: v })}
        placeholder="1:30"
      />
    </>
  );
}

function Cell({
  label,
  value,
  onChange,
  mode = "text",
  prefix,
  suffix,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  mode?: "numeric" | "decimal" | "text";
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className="md:sr-only block text-[11px] text-muted mb-1">{label}</span>
      <span
        className={cx(
          "flex items-center h-11 rounded-[10px] border border-line bg-field focus-within:border-lime px-2",
          disabled && "opacity-60",
        )}
      >
        {prefix && <span className="text-muted text-[13px] shrink-0 mr-1">{prefix}</span>}
        <input
          className="w-full min-w-0 bg-transparent text-center font-semibold outline-none placeholder:text-faint"
          inputMode={mode === "text" ? undefined : mode}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
        />
        {suffix && <span className="text-muted text-[13px] shrink-0">{suffix}</span>}
      </span>
    </label>
  );
}
