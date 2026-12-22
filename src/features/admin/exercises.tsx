"use client";

/** Zakładka „Ćwiczenia” panelu administratora: wyszukiwanie, edycja, ukrywanie i publikacja. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Banner, Button, Chip, ErrorState, Icon, Modal, Select, Skeleton, useToast } from "@/components/ui";
import { ExerciseForm } from "@/features/exercises/exercise-form";
import { useDictionaries } from "@/features/exercises/queries";
import { api, errorMessage } from "@/lib/api";
import { POZIOM_LABEL, STATUS_CWICZENIA_LABEL } from "@/lib/format";
import type { AdminExercise } from "@/lib/types";
import { AdminTable, useInvalidateAdmin } from "./shared";

const STATUS_TONE: Record<string, "lime" | "orange" | "red"> = {
  opublikowane: "lime",
  oczekuje: "orange",
  odrzucone: "red",
};

/** Okno tworzenia/edycji ćwiczenia (administrator). `exercise = null` – nowe ćwiczenie. */
export function ExerciseEditDialog({
  open,
  exercise,
  onClose,
}: {
  open: boolean;
  exercise: AdminExercise | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const invalidate = useInvalidateAdmin();

  const submit = async (data: unknown) => {
    if (exercise) await api.put(`/api/admin/exercises/${exercise.id}`, data);
    else await api.post("/api/admin/exercises", data);
    await invalidate();
    toast(exercise ? "Zapisano ćwiczenie." : "Dodano ćwiczenie do bazy.");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exercise ? `Edytuj: ${exercise.nazwa}` : "Nowe ćwiczenie"}
      size="lg"
      sheet
    >
      {open && (
        <>
          {exercise?.status === "oczekuje" && (
            <div className="mb-4">
              <Banner tone="orange" icon="info">
                To propozycja użytkownika{exercise.autor ? ` (${exercise.autor})` : ""}. Możesz ją poprawić
                przed akceptacją – ustaw status „Opublikowane”, aby dodać ją do bazy.
              </Banner>
            </div>
          )}
          <ExerciseForm
            key={exercise?.id ?? "new"}
            mode="admin"
            initial={exercise}
            submitLabel={exercise ? "Zapisz ćwiczenie" : "Dodaj ćwiczenie"}
            onCancel={onClose}
            onSubmit={submit}
          />
        </>
      )}
    </Modal>
  );
}

export function ExercisesTab() {
  const toast = useToast();
  const invalidate = useInvalidateAdmin();
  const dict = useDictionaries();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [grupa, setGrupa] = useState("");
  const [edit, setEdit] = useState<AdminExercise | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // wyszukiwanie dopiero po 250 ms przerwy w pisaniu
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams();
  if (debounced.trim()) qs.set("q", debounced.trim());
  if (status) qs.set("status", status);
  if (grupa) qs.set("grupa", grupa);
  const list = useQuery({
    queryKey: ["admin", "exercises", debounced, status, grupa],
    queryFn: ({ signal }) =>
      api.get<{ items: AdminExercise[] }>(`/api/admin/exercises?${qs.toString()}`, signal),
  });

  /** Ukrywa opublikowane ćwiczenie albo publikuje ukryte. */
  const toggleVisibility = async (c: AdminExercise) => {
    const next = c.status === "opublikowane" ? "ukryte" : "opublikowane";
    setBusy(c.id);
    try {
      await api.post(`/api/admin/exercises/${c.id}/status`, { status: next });
      toast(
        next === "ukryte"
          ? `Ukryto „${c.nazwa}”. Plany i historia zachowują to ćwiczenie.`
          : `Opublikowano „${c.nazwa}”.`,
      );
      await invalidate();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_190px_auto] items-end">
        <label className="relative block">
          <span className="sr-only">Szukaj ćwiczenia</span>
          <Icon
            name="search"
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Szukaj ćwiczenia"
            className="field pl-10"
          />
        </label>
        <Select aria-label="Partia" value={grupa} onChange={(e) => setGrupa(e.target.value)}>
          <option value="">Wszystkie partie</option>
          {dict.data?.grupy.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nazwa}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Każdy status</option>
          {Object.entries(STATUS_CWICZENIA_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Button icon="plus" onClick={() => setCreating(true)}>
          Nowe ćwiczenie
        </Button>
      </div>

      {list.isError ? (
        <div className="mt-4">
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        </div>
      ) : !list.data ? (
        <Skeleton className="h-64 mt-4" />
      ) : list.data.items.length === 0 ? (
        <p className="text-muted text-[14px] py-8 text-center">Brak ćwiczeń spełniających kryteria.</p>
      ) : (
        <div className="overflow-x-auto mt-4 -mx-1 max-h-[560px] overflow-y-auto">
          <AdminTable
            stickyHead
            className="min-w-[760px]"
            columns={["Ćwiczenie", "Partia", "Sprzęt", "Poziom", "Status", "Akcje"]}
          >
            {list.data.items.map((c) => (
              <tr key={c.id} className="[&>td]:px-3 [&>td]:py-2.5">
                <td>
                  <span className="font-semibold">{c.nazwa}</span>
                  {c.autor && c.status !== "opublikowane" && (
                    <span className="block text-muted text-[12px]">zgłosił(a): {c.autor}</span>
                  )}
                </td>
                <td>{c.grupa ?? "—"}</td>
                <td>{c.sprzet.nazwa}</td>
                <td className="text-muted">{POZIOM_LABEL[c.poziom]}</td>
                <td>
                  <Chip tone={STATUS_TONE[c.status] ?? "neutral"}>{STATUS_CWICZENIA_LABEL[c.status]}</Chip>
                </td>
                <td>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEdit(c)}>
                      Edytuj
                    </Button>
                    {(c.status === "opublikowane" || c.status === "ukryte") && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === c.id}
                        onClick={() => toggleVisibility(c)}
                      >
                        {c.status === "opublikowane" ? "Ukryj" : "Opublikuj"}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </div>
      )}
      {list.data && (
        <p className="text-muted text-[13px] mt-3">
          {list.data.items.length} ćwiczeń. Ćwiczeń używanych w planach i historii nie usuwamy – ukryte
          znikają z katalogu, ale zostają w zapisanych treningach.
        </p>
      )}
      <ExerciseEditDialog
        open={creating || !!edit}
        exercise={edit}
        onClose={() => {
          setEdit(null);
          setCreating(false);
        }}
      />
    </div>
  );
}
