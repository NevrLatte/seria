"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { Card, ErrorState, LoadingBlock, useToast } from "@/components/ui";
import { PlanEditor } from "@/features/plans/editor";
import { api } from "@/lib/api";
import type { PlanDTO } from "@/lib/types";
import { AdminGate } from "../../view";

export default function EditTemplatePage() {
  return (
    <AdminGate>
      <Editor />
    </AdminGate>
  );
}

function Editor() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ["admin", "template", id],
    queryFn: ({ signal }) =>
      api.get<{ plan: PlanDTO }>(`/api/admin/templates/${id}`, signal).then((r) => r.plan),
  });
  return (
    <>
      <AppHeader
        title="Edycja gotowego planu"
        sub="Zmiany zobaczą nowi użytkownicy. Skopiowane wcześniej plany pozostają bez zmian."
        back={{ href: "/admin?tab=plany", label: "Panel administratora" }}
      />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <Card className="p-6">
          <LoadingBlock rows={5} />
        </Card>
      ) : (
        <PlanEditor
          key={q.data.id + q.dataUpdatedAt}
          initial={q.data}
          title={q.data.nazwa}
          onCancel={() => router.push("/admin?tab=plany")}
          onSave={async (input) => {
            await api.put(`/api/admin/templates/${id}`, input);
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["admin"] }),
              qc.invalidateQueries({ queryKey: ["templates"] }),
            ]);
            toast("Zapisano gotowy plan.");
          }}
        />
      )}
    </>
  );
}
