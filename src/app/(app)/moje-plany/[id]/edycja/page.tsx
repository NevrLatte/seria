"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { useMyPlans } from "@/features/exercises/queries";
import { PlanEditorPanel } from "../../view";

export default function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const plans = useMyPlans();
  return (
    <>
      <AppHeader title="Edycja planu" back={{ href: `/moje-plany/${id}`, label: "Plan" }} />
      <PlanEditorPanel
        id={id}
        summary={plans.data?.items.find((p) => p.id === id)}
        onClose={() => router.push(`/moje-plany/${id}`)}
      />
    </>
  );
}
