"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { useToast } from "@/components/ui";
import { PlanEditor } from "@/features/plans/editor";
import { api } from "@/lib/api";
import type { PlanDTO } from "@/lib/types";

export default function NewPlanPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  return (
    <>
      <AppHeader title="Nowy plan" back={{ href: "/moje-plany", label: "Moje plany" }} />
      <PlanEditor
        initial={null}
        title="Nowy plan"
        onCancel={() => router.push("/moje-plany")}
        onSave={async (input) => {
          const r = await api.post<{ plan: PlanDTO }>("/api/plans", { plan: input });
          void qc.invalidateQueries({ queryKey: ["plans"] });
          toast("Plan utworzony");
          router.replace(`/moje-plany?plan=${r.plan.id}`);
        }}
      />
    </>
  );
}
