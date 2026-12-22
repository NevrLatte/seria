"use client";

/** Propozycje ćwiczeń od użytkowników, czekające na decyzję administratora. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Banner, Button, ErrorState, Modal, Skeleton, Textarea, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import type { AdminExercise } from "@/lib/types";
import { ExerciseEditDialog } from "./exercises";
import { AdminTable, useInvalidateAdmin } from "./shared";

type Decision = { decyzja: "akceptuj" } | { decyzja: "odrzuc"; powod: string };

export function ProposalsCard({ onNew }: { onNew: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidateAdmin();
  const q = useQuery({
    queryKey: ["admin", "exercises", "oczekuje"],
    queryFn: ({ signal }) =>
      api.get<{ items: AdminExercise[] }>("/api/admin/exercises?status=oczekuje", signal),
  });
  const [reject, setReject] = useState<AdminExercise | null>(null);
  const [edit, setEdit] = useState<AdminExercise | null>(null);
  const [powod, setPowod] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const decide = async (c: AdminExercise, body: Decision) => {
    setBusy(c.id);
    setErr(null);
    try {
      await api.post(`/api/admin/exercises/${c.id}/decision`, body);
      toast(
        body.decyzja === "akceptuj"
          ? `„${c.nazwa}” trafiło do bazy ćwiczeń.`
          : `Odrzucono propozycję „${c.nazwa}”. Autor zobaczy powód.`,
      );
      setReject(null);
      setPowod("");
      await invalidate();
    } catch (e) {
      // błąd odrzucenia pokazujemy w oknie z powodem, błąd akceptacji – w toaście
      if (body.decyzja === "odrzuc") setErr(errorMessage(e));
      else toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card p-5 lg:p-6" aria-labelledby="propozycje">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="propozycje" className="text-[18px] font-bold">
          Propozycje ćwiczeń do akceptacji
        </h2>
        <Button variant="secondary" icon="plus" onClick={onNew}>
          Nowe ćwiczenie
        </Button>
      </div>

      {q.isError ? (
        <div className="mt-4">
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </div>
      ) : !q.data ? (
        <Skeleton className="h-24 mt-4" />
      ) : q.data.items.length === 0 ? (
        <p className="text-muted text-[14px] mt-4">Brak propozycji czekających na decyzję.</p>
      ) : (
        <div className="overflow-x-auto mt-3 -mx-1">
          <AdminTable className="min-w-[720px]" columns={["Ćwiczenie", "Partia", "Sprzęt", "Autor", "Akcje"]}>
            {q.data.items.map((c) => (
              <tr key={c.id} className="[&>td]:px-3 [&>td]:py-2.5">
                <td>
                  <button
                    type="button"
                    className="font-semibold hover:underline text-left"
                    onClick={() => setEdit(c)}
                  >
                    {c.nazwa}
                  </button>
                </td>
                <td>{c.grupa ?? "—"}</td>
                <td>{c.sprzet.nazwa}</td>
                <td className="text-muted">{c.autor ?? "—"}</td>
                <td>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={busy === c.id}
                      onClick={() => decide(c, { decyzja: "akceptuj" })}
                    >
                      Akceptuj
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setReject(c)}>
                      Odrzuć
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </div>
      )}

      <Modal
        open={!!reject}
        onClose={() => setReject(null)}
        title={`Odrzucić „${reject?.nazwa ?? ""}”?`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReject(null)}>
              Anuluj
            </Button>
            <Button
              variant="danger"
              loading={busy === reject?.id}
              disabled={powod.trim().length < 3}
              onClick={() => reject && decide(reject, { decyzja: "odrzuc", powod: powod.trim() })}
            >
              Odrzuć propozycję
            </Button>
          </>
        }
      >
        <Textarea
          label="Powód (zobaczy go autor)"
          rows={3}
          maxLength={500}
          value={powod}
          onChange={(e) => setPowod(e.target.value)}
          placeholder="np. Takie ćwiczenie jest już w bazie jako „Wiosłowanie sztangą w opadzie”."
        />
        {err && (
          <div className="mt-3">
            <Banner tone="red" icon="alert">
              {err}
            </Banner>
          </div>
        )}
      </Modal>
      <ExerciseEditDialog open={!!edit} exercise={edit} onClose={() => setEdit(null)} />
    </section>
  );
}
