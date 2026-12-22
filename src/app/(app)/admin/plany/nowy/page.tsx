"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { useToast } from "@/components/ui";
import { PlanEditor } from "@/features/plans/editor";
import { api } from "@/lib/api";
import type { PlanDTO } from "@/lib/types";
import { AdminGate } from "../../view";

export default function NewTemplatePage() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  return (
    <AdminGate>
      <AppHeader
        title="Nowy gotowy plan"
        back={{ href: "/admin?tab=plany", label: "Panel administratora" }}
      />
      <PlanEditor
        initial={null}
        title="Nowy gotowy plan"
        onCancel={() => router.push("/admin?tab=plany")}
        onSave={async (input) => {
          const r = await api.post<{ plan: PlanDTO }>("/api/admin/templates", input);
          await Promise.all([
            qc.invalidateQueries({ queryKey: ["admin"] }),
            qc.invalidateQueries({ queryKey: ["templates"] }),
          ]);
          toast("Utworzono gotowy plan.");
          router.replace(`/admin/plany/${r.plan.id}`);
        }}
      />
    </AdminGate>
  );
}
