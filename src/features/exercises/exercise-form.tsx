"use client";

import { useState } from "react";
import { Controller } from "react-hook-form";
import { Banner, Button, Checkbox, Input, LoadingBlock, Select, Textarea, cx } from "@/components/ui";
import { useDictionaries } from "@/features/exercises/queries";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { POZIOM_LABEL, STATUS_CWICZENIA_LABEL, TRYB_OBCIAZENIA_LABEL, TYP_POMIARU_LABEL } from "@/lib/format";
import type { ExerciseDTO } from "@/lib/types";
import { exerciseAdminSchema, exerciseProposalSchema } from "@/lib/validation";

type AdminValues = import("zod").infer<typeof exerciseAdminSchema>;

/** Formularz ćwiczenia: propozycja użytkownika albo edycja w panelu administratora (status, grupa dominująca). */
export function ExerciseForm({
  mode,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  mode: "propozycja" | "admin";
  initial?: ExerciseDTO | null;
  submitLabel: string;
  onSubmit: (v: AdminValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const dict = useDictionaries();
  const [error, setError] = useState<string | null>(null);
  const schema = mode === "admin" ? exerciseAdminSchema : exerciseProposalSchema;
  const form = useZodForm(schema as typeof exerciseAdminSchema, {
    defaultValues: {
      nazwa: initial?.nazwa ?? "",
      sprzet_id: (initial?.sprzet.id ?? "") as unknown as number,
      partie_glowne: initial?.partie.filter((p) => p.rola === "glowna").map((p) => p.id) ?? [],
      partie_pomocnicze: initial?.partie.filter((p) => p.rola !== "glowna").map((p) => p.id) ?? [],
      poziom: (initial?.poziom as AdminValues["poziom"]) ?? "poczatkujacy",
      typ_pomiaru: (initial?.typ_pomiaru as AdminValues["typ_pomiaru"]) ?? "ciezar_powtorzenia",
      tryb_obciazenia: (initial?.tryb_obciazenia as AdminValues["tryb_obciazenia"]) ?? "calkowity",
      jednostronne: initial?.jednostronne ?? false,
      technika: initial?.technika.join("\n") ?? "",
      media_url: initial?.media_url ?? null,
      ...(mode === "admin"
        ? {
            status:
              (initial?.status === "odrzucone" ? "oczekuje" : (initial?.status as AdminValues["status"])) ??
              "opublikowane",
            grupa_dominujaca_id: (initial?.grupa_id ?? "") as unknown as number,
          }
        : {}),
    },
  });
  const { register, handleSubmit, control, formState, reset } = form;
  const submit = handleSubmit(async (d) => {
    setError(null);
    try {
      await onSubmit(d);
      if (!initial) reset();
    } catch (e) {
      setError(applyServerErrors(form, e));
    }
  });
  if (!dict.data) return <LoadingBlock rows={4} />;
  const muscles = dict.data.grupy.flatMap((g) => g.miesnie.map((m) => ({ ...m, grupa: g.nazwa })));

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error && (
        <Banner tone="red" icon="alert">
          {error}
        </Banner>
      )}
      <Input
        label="Nazwa"
        placeholder="np. Wiosłowanie T-bar"
        error={formState.errors.nazwa?.message}
        {...register("nazwa")}
      />
      <div className="grid sm:grid-cols-2 gap-4">
        <Select label="Sprzęt" error={formState.errors.sprzet_id?.message} {...register("sprzet_id")}>
          <option value="">Wybierz…</option>
          {dict.data.sprzet.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nazwa}
            </option>
          ))}
        </Select>
        <Select label="Poziom" {...register("poziom")}>
          {Object.entries(POZIOM_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select label="Sposób pomiaru" {...register("typ_pomiaru")}>
          {Object.entries(TYP_POMIARU_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select label="Obciążenie" {...register("tryb_obciazenia")}>
          {Object.entries(TRYB_OBCIAZENIA_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        {mode === "admin" && (
          <>
            <Select label="Status" {...register("status")}>
              {(["opublikowane", "ukryte", "szkic", "oczekuje"] as const).map((k) => (
                <option key={k} value={k}>
                  {STATUS_CWICZENIA_LABEL[k] ?? k}
                </option>
              ))}
            </Select>
            <Select
              label="Grupa dominująca"
              hint="do statystyk serii na partię"
              {...register("grupa_dominujaca_id", {
                setValueAs: (v) => (v === "" || v === null ? null : Number(v)),
              })}
            >
              <option value="">Automatycznie (pierwsza partia główna)</option>
              {dict.data.grupy.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nazwa}
                </option>
              ))}
            </Select>
          </>
        )}
      </div>
      <Controller
        control={control}
        name="partie_glowne"
        render={({ field, fieldState }) => (
          <MusclePicker
            label="Mięśnie główne"
            muscles={muscles}
            value={(field.value as number[]) ?? []}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="partie_pomocnicze"
        render={({ field }) => (
          <MusclePicker
            label="Mięśnie pomocnicze (opcjonalnie)"
            muscles={muscles}
            value={(field.value as number[]) ?? []}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="jednostronne"
        render={({ field }) => (
          <Checkbox
            label="Ćwiczenie jednostronne (każda strona osobno)"
            checked={!!field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Textarea
        label="Technika (każdy krok w nowej linii)"
        rows={4}
        placeholder={"Ustaw stopy na szerokość bioder.\nTrzymaj neutralne plecy."}
        error={formState.errors.technika?.message}
        {...register("technika")}
      />
      <Input
        label="Link do zdjęcia/filmu (https, opcjonalnie)"
        placeholder="https://…"
        error={formState.errors.media_url?.message}
        {...register("media_url", { setValueAs: (v) => (v ? v : null) })}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={formState.isSubmitting}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Anuluj
          </Button>
        )}
      </div>
    </form>
  );
}

export function MusclePicker({
  label,
  muscles,
  value,
  onChange,
  error,
}: {
  label: string;
  muscles: { id: number; nazwa: string; grupa: string }[];
  value: number[];
  onChange: (v: number[]) => void;
  error?: string;
}) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {muscles.map((m) => {
          const on = value.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])}
              className={cx(
                "h-9 px-3 rounded-full border text-[13px]",
                on
                  ? "bg-lime text-lime-ink border-lime font-semibold"
                  : "border-line-strong text-ink/85 hover:border-muted",
              )}
            >
              {m.nazwa}
              <span className={cx("ml-1 text-[11px]", on ? "text-lime-ink/70" : "text-faint")}>
                {m.grupa}
              </span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-red text-[13px] mt-1.5">{error}</p>}
    </fieldset>
  );
}
