"use client";

import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import { Chip, ErrorState, LoadingBlock } from "@/components/ui";
import { PlanDaysPreview } from "@/features/plans/preview";
import { TemplateActions } from "@/features/plans/template-actions";
import { api } from "@/lib/api";
import { CEL_LABEL, POZIOM_LABEL } from "@/lib/format";
import type { PlanDTO } from "@/lib/types";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useQuery({
    queryKey: ["template", id],
    queryFn: ({ signal }) => api.get<{ plan: PlanDTO }>(`/api/templates/${id}`, signal),
  });
  const p = q.data?.plan;
  return (
    <>
      <AppHeader title={p?.nazwa ?? "Plan"} back={{ href: "/gotowe-plany", label: "Gotowe plany" }} />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !p ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Chip tone="olive">{CEL_LABEL[p.cel]}</Chip>
            <Chip>{POZIOM_LABEL[p.poziom]}</Chip>
            <Chip>
              {p.dni_w_tygodniu}× w tygodniu · {p.liczba_tygodni} tyg.
              {p.szacowany_czas_min ? ` · ${p.szacowany_czas_min} min` : ""}
            </Chip>
          </div>
          {p.opis && <p className="text-muted">{p.opis}</p>}
          <PlanDaysPreview plan={p} />
          <TemplateActions id={p.id} block />
        </div>
      )}
    </>
  );
}
