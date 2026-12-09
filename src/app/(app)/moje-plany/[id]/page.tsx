"use client";

import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { ButtonLink, Card, Chip, ErrorState, LoadingBlock } from "@/components/ui";
import { useMyPlans } from "@/features/exercises/queries";
import { ActivationButton, PlanIconActions } from "@/features/plans/plan-actions";
import { PlanDaysPreview } from "@/features/plans/preview";
import { api } from "@/lib/api";
import { CEL_LABEL, formatDate, POZIOM_LABEL } from "@/lib/format";
import type { PlanDTO } from "@/lib/types";
import { planLine } from "../view";

const REASON: Record<string, string> = {
  ukonczona: "ukończona",
  zastapiona: "zastąpiona innym planem",
  zakonczona_wczesniej: "zakończona wcześniej",
};

export default function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const plans = useMyPlans();
  const q = useQuery({
    queryKey: ["plan", id, "full"],
    queryFn: ({ signal }) =>
      api.get<{
        plan: PlanDTO;
        realizacje: {
          id: string;
          aktywna: boolean;
          biezacy_tydzien: number;
          data_startu: string;
          data_zakonczenia: string | null;
          powod_zakonczenia: string | null;
        }[];
      }>(`/api/plans/${id}`, signal),
  });
  const summary = plans.data?.items.find((p) => p.id === id);
  const p = q.data?.plan;
  return (
    <>
      <AppHeader
        title={p?.nazwa ?? "Plan"}
        back={{ href: "/moje-plany", label: "Moje plany" }}
        sub={summary ? planLine(summary) : undefined}
      />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !p ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Chip tone="olive">{CEL_LABEL[p.cel]}</Chip>
            <Chip>{POZIOM_LABEL[p.poziom]}</Chip>
            {p.krok_progresji_kg && (
              <Chip>Progresja +{String(p.krok_progresji_kg).replace(".", ",")} kg</Chip>
            )}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {summary && <ActivationButton plan={summary} />}
            {summary?.stan !== "zarchiwizowany" && (
              <ButtonLink href={`/moje-plany/${id}/edycja`} variant="secondary" icon="pencil">
                Edytuj
              </ButtonLink>
            )}
            <div className="flex">
              <PlanIconActions plan={p} onDeleted={() => router.replace("/moje-plany")} />
            </div>
          </div>
          <PlanDaysPreview plan={p} withLoad />
          {q.data!.realizacje.length > 0 && (
            <Card className="p-5">
              <h2 className="font-bold mb-2">Realizacje</h2>
              <ul className="divide-y divide-line text-[14px]">
                {q.data!.realizacje.map((r) => (
                  <li key={r.id} className="py-2.5 flex justify-between gap-3">
                    <span>
                      od {formatDate(r.data_startu)}
                      {r.data_zakonczenia ? ` do ${formatDate(r.data_zakonczenia)}` : ""}
                    </span>
                    <span className="text-muted">
                      {r.aktywna
                        ? `w toku · tydzień ${r.biezacy_tydzien}`
                        : (REASON[r.powod_zakonczenia ?? ""] ?? "zakończona")}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
