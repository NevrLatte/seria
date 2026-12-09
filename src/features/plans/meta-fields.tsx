"use client";

/** Ogólne ustawienia planu w edytorze: nazwa, cel, liczba tygodni, poziom, opis, progresja. */
import { Checkbox, Input, Select, Textarea } from "@/components/ui";
import { CEL_LABEL, POZIOM_LABEL } from "@/lib/format";
import { weeksLabel, type Meta } from "./editor-model";

interface Props {
  meta: Meta;
  onChange: (patch: Partial<Meta>) => void;
}

function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export function MetaFields({ meta, onChange }: Props) {
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-3">
        <Input
          label="Nazwa planu"
          value={meta.nazwa}
          maxLength={80}
          onChange={(e) => onChange({ nazwa: e.target.value })}
        />
        <Select label="Cel" value={meta.cel} onChange={(e) => onChange({ cel: e.target.value })}>
          <Options labels={CEL_LABEL} />
        </Select>
        <Select
          label="Czas trwania"
          value={meta.liczba_tygodni}
          onChange={(e) => onChange({ liczba_tygodni: e.target.value })}
        >
          {Array.from({ length: 52 }, (_, i) => i + 1).map((w) => (
            <option key={w} value={w}>
              {w} {weeksLabel(w)}
            </option>
          ))}
        </Select>
      </div>
      <details className="mt-3 group">
        <summary className="cursor-pointer text-[14px] text-muted hover:text-ink select-none">
          Więcej ustawień (poziom, opis, czas treningu)
        </summary>
        <div className="grid sm:grid-cols-3 gap-3 mt-3">
          <Select label="Poziom" value={meta.poziom} onChange={(e) => onChange({ poziom: e.target.value })}>
            <Options labels={POZIOM_LABEL} />
          </Select>
          <Input
            label="Czas treningu (min)"
            inputMode="numeric"
            placeholder="auto"
            value={meta.czas}
            onChange={(e) => onChange({ czas: e.target.value })}
          />
          <Textarea
            wrapClass="sm:col-span-3"
            label="Opis"
            rows={2}
            maxLength={500}
            value={meta.opis}
            onChange={(e) => onChange({ opis: e.target.value })}
          />
        </div>
      </details>
    </>
  );
}

/** Przełącznik automatycznej progresji z polem kroku w kg. */
export function ProgressionField({ meta, onChange }: Props) {
  return (
    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
      <Checkbox
        label={<span>Automatyczna progresja: +</span>}
        checked={meta.progresja}
        onChange={(v) => onChange({ progresja: v })}
      />
      {meta.progresja && (
        <>
          <input
            aria-label="Krok progresji (kg)"
            inputMode="decimal"
            className="field !min-h-9 !h-9 w-16 text-center !px-1"
            value={meta.krok}
            onChange={(e) => onChange({ krok: e.target.value })}
          />
          <span className="text-[14px] text-ink/85">kg po wykonaniu wszystkich serii</span>
        </>
      )}
    </div>
  );
}
