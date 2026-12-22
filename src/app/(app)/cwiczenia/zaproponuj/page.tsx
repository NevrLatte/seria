"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/components/layout/app-shell";
import { Card, Chip, EmptyState, LoadingBlock, useToast } from "@/components/ui";
import { ExerciseForm } from "@/features/exercises/exercise-form";
import { api } from "@/lib/api";
import { formatDate, STATUS_CWICZENIA_LABEL } from "@/lib/format";
import type { MyProposals } from "@/lib/types";

export default function ProposePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const mine = useQuery({
    queryKey: ["exercises-mine"],
    queryFn: ({ signal }) => api.get<{ items: MyProposals }>("/api/exercises/mine", signal),
  });
  return (
    <>
      <AppHeader
        title="Zaproponuj ćwiczenie"
        sub="Brakuje ćwiczenia w bazie? Wyślij propozycję – po akceptacji administratora trafi do katalogu."
        back={{ href: "/cwiczenia", label: "Baza ćwiczeń" }}
      />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <Card className="p-5 lg:p-6">
          <ExerciseForm
            mode="propozycja"
            submitLabel="Wyślij propozycję"
            onSubmit={async (d) => {
              await api.post("/api/exercises", d);
              toast("Propozycja wysłana – administrator ją sprawdzi");
              void qc.invalidateQueries({ queryKey: ["exercises-mine"] });
            }}
          />
        </Card>
        <Card className="p-5">
          <h2 className="text-[18px] font-bold mb-3">Moje zgłoszenia</h2>
          {!mine.data ? (
            <LoadingBlock rows={2} />
          ) : mine.data.items.length === 0 ? (
            <EmptyState icon="note" title="Brak zgłoszeń" />
          ) : (
            <ul className="divide-y divide-line">
              {mine.data.items.map((c) => (
                <li key={c.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{c.nazwa}</span>
                    <Chip
                      tone={
                        c.status === "opublikowane" ? "lime" : c.status === "odrzucone" ? "red" : "orange"
                      }
                    >
                      {STATUS_CWICZENIA_LABEL[c.status] ?? c.status}
                    </Chip>
                  </div>
                  <p className="text-muted text-[13px] mt-1">Wysłano {formatDate(c.utworzono)}</p>
                  {c.status === "odrzucone" && c.powod_decyzji && (
                    <p className="text-[13px] mt-1 text-red">Powód: {c.powod_decyzji}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
