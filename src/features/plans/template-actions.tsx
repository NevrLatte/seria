"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import type { PlanDTO } from "@/lib/types";

/** Kopia szablonu do własnych planów (atomowa po stronie serwera). */
export function TemplateActions({ id, block = false }: { id: string; block?: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<"copy" | "edit" | null>(null);
  const copy = async (edit: boolean) => {
    setBusy(edit ? "edit" : "copy");
    try {
      const r = await api.post<{ plan: PlanDTO }>(`/api/plans/${id}/copy`, {});
      void qc.invalidateQueries({ queryKey: ["plans"] });
      toast(`Dodano „${r.plan.nazwa}” do Twoich planów`);
      router.push(edit ? `/moje-plany/${r.plan.id}/edycja` : `/moje-plany?plan=${r.plan.id}`);
    } catch (e) {
      toast(errorMessage(e), "error");
      setBusy(null);
    }
  };
  return (
    <div className={block ? "flex flex-col gap-2.5" : "flex flex-wrap gap-2.5"}>
      <Button
        variant="secondary"
        loading={busy === "edit"}
        disabled={!!busy}
        onClick={() => copy(true)}
        block={block}
      >
        Dostosuj przed dodaniem
      </Button>
      <Button loading={busy === "copy"} disabled={!!busy} onClick={() => copy(false)} block={block}>
        Dodaj do moich planów
      </Button>
    </div>
  );
}
