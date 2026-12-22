"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useUser } from "@/components/providers/session";
import { Banner, Button, IconButton, Input, Modal, Skeleton, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { formatDate, formatKg, formatNumber } from "@/lib/format";
import { dayKey } from "@/lib/time";
import { measurementSchema } from "@/lib/validation";

type Measurement = {
  id: string;
  data_pomiaru: string;
  masa_kg: number | null;
  tkanka_tluszczowa_proc: number | null;
};

/** Pomiary ciała: dodawanie, edycja i usuwanie. Dane prywatne – widoczne tylko dla właściciela konta. */
export function MeasurementsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const user = useUser();
  const toast = useToast();
  const list = useQuery({
    queryKey: ["measurements"],
    enabled: open,
    queryFn: ({ signal }) => api.get<{ items: Measurement[] }>("/api/measurements", signal),
  });
  const [editing, setEditing] = useState<Measurement | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["measurements"] }),
      qc.invalidateQueries({ queryKey: ["progress"] }),
    ]);

  const remove = async (m: Measurement) => {
    if (!confirm(`Usunąć pomiar z ${formatDate(m.data_pomiaru + "T12:00:00Z")}?`)) return;
    setDeleting(m.id);
    try {
      await api.del(`/api/measurements/${m.id}`);
      await refresh();
      toast("Usunięto pomiar.");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Pomiary ciała" sheet>
      <MeasurementForm
        key={editing?.id ?? "new"}
        today={dayKey(new Date(), user.strefa_czasowa)}
        initial={editing}
        onCancel={editing ? () => setEditing(null) : undefined}
        onSaved={async () => {
          await refresh();
          toast(editing ? "Zapisano pomiar." : "Dodano pomiar.");
          setEditing(null);
        }}
      />
      <h3 className="font-semibold text-[15px] mt-6 mb-2">Zapisane pomiary</h3>
      {!list.data ? (
        <div className="space-y-2">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : list.data.items.length === 0 ? (
        <p className="text-muted text-[14px]">Brak pomiarów.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.data.items.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2">
              <span className="text-muted text-[14px] w-28 shrink-0">
                {formatDate(m.data_pomiaru + "T12:00:00Z")}
              </span>
              <span className="num text-[18px] flex-1">
                {formatKg(m.masa_kg, 1)}
                {m.tkanka_tluszczowa_proc !== null && (
                  <span className="text-muted text-[14px] font-sans">
                    {" "}
                    · {formatNumber(m.tkanka_tluszczowa_proc, 1)}% tk. tł.
                  </span>
                )}
              </span>
              <IconButton
                icon="pencil"
                label={`Edytuj pomiar z ${m.data_pomiaru}`}
                onClick={() => setEditing(m)}
              />
              <IconButton
                icon="trash"
                label={`Usuń pomiar z ${m.data_pomiaru}`}
                disabled={deleting === m.id}
                onClick={() => remove(m)}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="text-faint text-[12px] mt-4">
        Pomiary są prywatne – nie widzi ich nikt poza Tobą, także administrator.
      </p>
    </Modal>
  );
}

function MeasurementForm({
  today,
  initial,
  onSaved,
  onCancel,
}: {
  today: string;
  initial: Measurement | null;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const form = useZodForm(measurementSchema, {
    defaultValues: {
      data_pomiaru: initial?.data_pomiaru ?? today,
      masa_kg: (initial?.masa_kg !== null && initial?.masa_kg !== undefined
        ? String(initial.masa_kg).replace(".", ",")
        : "") as unknown as number,
      tkanka_tluszczowa_proc: (initial?.tkanka_tluszczowa_proc != null
        ? String(initial.tkanka_tluszczowa_proc).replace(".", ",")
        : "") as unknown as number,
    },
  });
  const [err, setErr] = useState<string | null>(null);
  const e = form.formState.errors;
  const submit = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      if (initial) await api.put(`/api/measurements/${initial.id}`, v);
      else await api.post("/api/measurements", v);
      await onSaved();
    } catch (x) {
      setErr(applyServerErrors(form, x));
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          label="Data"
          type="date"
          max={today}
          error={e.data_pomiaru?.message}
          {...form.register("data_pomiaru")}
        />
        <Input
          label="Masa ciała [kg]"
          inputMode="decimal"
          autoComplete="off"
          placeholder="np. 78,4"
          error={e.masa_kg?.message}
          {...form.register("masa_kg")}
        />
        <Input
          label="Tkanka tłuszczowa [%]"
          hint="opcjonalnie"
          inputMode="decimal"
          autoComplete="off"
          error={e.tkanka_tluszczowa_proc?.message}
          {...form.register("tkanka_tluszczowa_proc")}
        />
      </div>
      {err && (
        <Banner tone="red" icon="alert">
          {err}
        </Banner>
      )}
      <div className="flex gap-2">
        <Button type="submit" icon={initial ? "check" : "plus"} loading={form.formState.isSubmitting}>
          {initial ? "Zapisz pomiar" : "Dodaj pomiar"}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Anuluj edycję
          </Button>
        )}
      </div>
    </form>
  );
}
