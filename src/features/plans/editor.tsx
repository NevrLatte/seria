"use client";

/** Edytor planu treningowego: ustawienia ogólne, zakładki dni, ćwiczenia z celami i nadpisaniami tygodniowymi. */
import { useMemo, useState, type ReactNode } from "react";
import { Banner, Button, Icon, Modal, cx } from "@/components/ui";
import { ExercisePicker } from "@/features/exercises/picker";
import { useCatalog } from "@/features/exercises/queries";
import type { PlanDTO } from "@/lib/types";
import type { PlanInput } from "@/lib/validation";
import {
  MAX_DAYS,
  MAX_EXERCISES_PER_DAY,
  fromDTO,
  newExercise,
  newKey,
  validatePlan,
  type EdDay,
  type EdExercise,
  type Meta,
} from "./editor-model";
import { ExerciseRow, ROW_GRID } from "./exercise-row";
import { MetaFields, ProgressionField } from "./meta-fields";
import { WeeksTable } from "./weeks-table";

interface Props {
  initial: PlanDTO | null;
  title?: string;
  headerActions?: ReactNode;
  onSave: (input: PlanInput) => Promise<void>;
  onCancel?: () => void;
  allowDraft?: boolean;
  activeNote?: string | null;
}

export function PlanEditor({
  initial,
  title = "Edycja planu",
  headerActions,
  onSave,
  onCancel,
  allowDraft = true,
  activeNote,
}: Props) {
  const init = useMemo(() => fromDTO(initial), [initial]);
  const [meta, setMeta] = useState<Meta>(init.meta);
  const [days, setDays] = useState<EdDay[]>(init.days);
  const [dayKey, setDayKey] = useState(init.days[0]?.key ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [weeksFor, setWeeksFor] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const catalog = useCatalog();
  const day = days.find((d) => d.key === dayKey) ?? days[0];

  // --- zmiany stanu (każda oznacza formularz jako zmieniony) ---

  const updateMeta = (patch: Partial<Meta>) => {
    setMeta((m) => ({ ...m, ...patch }));
    setDirty(true);
  };

  const updateDay = (key: string, fn: (d: EdDay) => EdDay) => {
    setDays((ds) => ds.map((d) => (d.key === key ? fn(d) : d)));
    setDirty(true);
  };

  /** Zmienia listę ćwiczeń bieżącego dnia. */
  const updateExercises = (fn: (list: EdExercise[]) => EdExercise[]) => {
    if (day) updateDay(day.key, (d) => ({ ...d, cwiczenia: fn(d.cwiczenia) }));
  };

  const updateExercise = (exKey: string, patch: Partial<EdExercise>) =>
    updateExercises((list) => list.map((c) => (c.key === exKey ? { ...c, ...patch } : c)));

  const removeExercise = (exKey: string) => updateExercises((list) => list.filter((c) => c.key !== exKey));

  const moveExercise = (i: number, direction: -1 | 1) =>
    updateExercises((list) => {
      const j = i + direction;
      if (j < 0 || j >= list.length) return list;
      const copy = [...list];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  const addExercise = (id: string) => {
    const c = catalog.data?.items.find((x) => x.id === id);
    if (!c) return;
    const cw = { id: c.id, nazwa: c.nazwa, typ_pomiaru: c.typ_pomiaru, tryb_obciazenia: c.tryb_obciazenia };
    updateExercises((list) => [...list, newExercise(cw)]);
  };

  const addDay = () => {
    if (days.length >= MAX_DAYS) return;
    const letter = String.fromCharCode(65 + days.length);
    const added: EdDay = { key: newKey(), nazwa: `Dzień ${letter}`, cwiczenia: [] };
    setDays((ds) => [...ds, added]);
    setDayKey(added.key);
    setDirty(true);
  };

  const removeDay = (key: string) => {
    if (days.length <= 1) return;
    const d = days.find((x) => x.key === key);
    const msg = `Usunąć „${d?.nazwa}” wraz z ćwiczeniami? Historia treningów zostanie zachowana.`;
    if (d?.cwiczenia.length && !confirm(msg)) return;
    const rest = days.filter((x) => x.key !== key);
    setDays(rest);
    setDayKey(rest[0].key);
    setDirty(true);
  };

  const save = async (status: Meta["status"]) => {
    const result = validatePlan({ ...meta, status }, days);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    setBusy(true);
    try {
      await onSave(result.data);
      setDirty(false);
    } catch (e) {
      setErrors([e instanceof Error ? e.message : "Nie udało się zapisać planu"]);
    } finally {
      setBusy(false);
    }
  };

  const weeksEx = day?.cwiczenia.find((c) => c.key === weeksFor) ?? null;

  return (
    <section className="card p-5 lg:p-6" aria-label={title}>
      <div className="flex items-center justify-between gap-3 mb-5">
        <h2 className="text-[20px] font-bold">{title}</h2>
        <div className="flex items-center gap-1">{headerActions}</div>
      </div>
      {activeNote && (
        <div className="mb-4">
          <Banner tone="neutral" icon="info">
            {activeNote}
          </Banner>
        </div>
      )}

      <MetaFields meta={meta} onChange={updateMeta} />

      <DayTabs days={days} activeKey={day?.key} onSelect={setDayKey} onAdd={addDay} />

      {day && (
        <div role="tabpanel" className="mt-4">
          <div className="flex items-center gap-2 mb-2">
            <label className="flex-1 flex items-center gap-2 min-w-0">
              <span className="text-muted text-[13px] shrink-0">Nazwa dnia</span>
              <input
                className="field !min-h-9 !h-9 text-[14px] max-w-[260px]"
                value={day.nazwa}
                maxLength={60}
                onChange={(e) => updateDay(day.key, (d) => ({ ...d, nazwa: e.target.value }))}
              />
            </label>
            <Button
              variant="ghost"
              size="sm"
              icon="trash"
              disabled={days.length <= 1}
              onClick={() => removeDay(day.key)}
              aria-label={`Usuń ${day.nazwa}`}
            >
              <span className="hidden sm:inline">Usuń dzień</span>
            </Button>
          </div>

          {/* nagłówek tabeli (desktop) */}
          <div
            className={cx(
              "hidden md:grid gap-2 px-1 py-2 text-[11px] uppercase tracking-[0.08em] text-muted font-semibold border-b border-line",
              ROW_GRID,
            )}
          >
            <span />
            <span>Ćwiczenie</span>
            <span className="text-center">Serie</span>
            <span className="text-center">Powt.</span>
            <span className="text-center">Ciężar kg</span>
            <span className="text-center">Przerwa</span>
            <span />
          </div>
          <ol>
            {day.cwiczenia.map((c, i) => (
              <ExerciseRow
                key={c.key}
                ex={c}
                isFirst={i === 0}
                isLast={i === day.cwiczenia.length - 1}
                onChange={(patch) => updateExercise(c.key, patch)}
                onMove={(direction) => moveExercise(i, direction)}
                onRemove={() => removeExercise(c.key)}
                onOpenWeeks={() => setWeeksFor(c.key)}
              />
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            disabled={day.cwiczenia.length >= MAX_EXERCISES_PER_DAY}
            className="mt-4 w-full h-12 rounded-[12px] border border-dashed border-line-strong bg-raised/40 font-semibold inline-flex items-center justify-center gap-2 hover:bg-raised"
          >
            <Icon name="plus" size={18} /> Dodaj ćwiczenie z bazy
          </button>
        </div>
      )}

      {errors.length > 0 && (
        <div className="mt-4" role="alert">
          <Banner tone="red" icon="alert">
            <ul className="space-y-0.5">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </Banner>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mt-5 pt-5 border-t border-line">
        <ProgressionField meta={meta} onChange={updateMeta} />
        <div className="flex gap-2.5">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              {dirty ? "Anuluj" : "Zamknij"}
            </Button>
          )}
          {allowDraft && (
            <Button variant="secondary" loading={busy} onClick={() => save("szkic")}>
              Zapisz szkic
            </Button>
          )}
          <Button loading={busy} onClick={() => save("opublikowany")}>
            Zapisz plan
          </Button>
        </div>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        items={(catalog.data?.items ?? []).map((c) => ({
          id: c.id,
          nazwa: c.nazwa,
          grupa: c.grupa,
          sprzet: c.sprzet.nazwa,
        }))}
        exclude={day?.cwiczenia.map((c) => c.cw.id) ?? []}
        onPick={addExercise}
        title="Dodaj ćwiczenie do dnia"
      />

      <Modal
        open={!!weeksEx}
        onClose={() => setWeeksFor(null)}
        title={`Tygodnie: ${weeksEx?.cw.nazwa ?? ""}`}
        size="lg"
      >
        {weeksEx && (
          <WeeksTable
            ex={weeksEx}
            weeks={Number(meta.liczba_tygodni) || 1}
            onChange={(rows) => updateExercise(weeksEx.key, { tygodnie: rows })}
          />
        )}
      </Modal>
    </section>
  );
}

function DayTabs({
  days,
  activeKey,
  onSelect,
  onAdd,
}: {
  days: EdDay[];
  activeKey?: string;
  onSelect: (key: string) => void;
  onAdd: () => void;
}) {
  return (
    <div
      className="flex items-end gap-1 border-b border-line mt-5 scroll-x"
      role="tablist"
      aria-label="Dni planu"
    >
      {days.map((d) => (
        <button
          key={d.key}
          type="button"
          role="tab"
          aria-selected={d.key === activeKey}
          onClick={() => onSelect(d.key)}
          className={cx(
            "h-12 px-4 text-[14px] font-semibold whitespace-nowrap border-b-2 -mb-px",
            d.key === activeKey ? "border-lime text-ink" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {d.nazwa || "Bez nazwy"}
        </button>
      ))}
      <button
        type="button"
        onClick={onAdd}
        disabled={days.length >= MAX_DAYS}
        className="h-12 px-3 text-[14px] font-semibold text-lime whitespace-nowrap disabled:opacity-40"
      >
        + Dodaj dzień
      </button>
    </div>
  );
}
