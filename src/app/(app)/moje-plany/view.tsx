"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import {
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  LoadingBlock,
  Skeleton,
  cx,
  useToast,
} from "@/components/ui";
import { useMyPlans } from "@/features/exercises/queries";
import { PlanEditor } from "@/features/plans/editor";
import { ActivationButton, PlanIconActions } from "@/features/plans/plan-actions";
import { api } from "@/lib/api";
import { formatDayMonth } from "@/lib/format";
import { refreshPackage } from "@/lib/offline/sync";
import { useUser } from "@/components/providers/session";
import type { MyPlan, PlanDTO } from "@/lib/types";

export function planLine(p: MyPlan) {
  const parts = [`${p.dni_w_tygodniu} ${p.dni_w_tygodniu === 1 ? "dzień" : "dni"}`];
  if (p.stan === "aktywny") parts.push(`tydzień ${p.biezacy_tydzien} z ${p.liczba_tygodni}`);
  else if (p.stan === "szkic") parts.push(`szkic · edytowano ${formatDayMonth(p.zmieniono)}`);
  else if (p.stan === "ukonczony") parts.push(`ukończony ${p.ukonczono ? formatDayMonth(p.ukonczono) : ""}`);
  else if (p.stan === "zarchiwizowany") parts.push("zarchiwizowany");
  else parts.push("własny");
  if (p.plan_zrodlowy) parts.push(`na bazie „${p.plan_zrodlowy.nazwa.replace(/ — .*/, "")}”`);
  return parts.join(" · ");
}

export function MyPlansView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const plans = useMyPlans();
  const [showArchived, setShowArchived] = useState(false);
  const items = plans.data?.items ?? [];
  const visible = items.filter((p) => p.stan !== "zarchiwizowany");
  const archived = items.filter((p) => p.stan === "zarchiwizowany");
  const selectedId = params.get("plan") ?? visible[0]?.id ?? null;

  return (
    <>
      <AppHeader
        title="Moje plany"
        sub="Twórz własne plany lub edytuj te dodane z katalogu."
        actions={
          <>
            <ButtonLink href="/gotowe-plany" variant="secondary">
              Przeglądaj gotowe
            </ButtonLink>
            <ButtonLink href="/moje-plany/nowy" icon="plus">
              Nowy plan
            </ButtonLink>
          </>
        }
      />
      {plans.isError && !plans.data ? (
        <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
      ) : !plans.data ? (
        <div className="grid lg:grid-cols-[300px_1fr] gap-6">
          <Skeleton className="h-[300px]" />
          <Skeleton className="h-[500px] hidden lg:block" />
        </div>
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon="pencil"
            title="Nie masz jeszcze planów"
            action={
              <div className="flex gap-2.5 justify-center">
                <ButtonLink href="/gotowe-plany" variant="secondary">
                  Wybierz gotowy
                </ButtonLink>
                <ButtonLink href="/moje-plany/nowy" icon="plus">
                  Nowy plan
                </ButtonLink>
              </div>
            }
          >
            Skopiuj sprawdzony plan z katalogu i dostosuj go do siebie albo zbuduj własny od zera.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
          <nav aria-label="Lista planów" className="card p-2.5">
            <ul className="flex flex-col gap-1">
              {visible.map((p) => (
                <PlanItem
                  key={p.id}
                  p={p}
                  active={p.id === selectedId}
                  onSelect={() => router.replace(`${pathname}?plan=${p.id}`, { scroll: false })}
                />
              ))}
            </ul>
            {archived.length > 0 && (
              <div className="mt-2 border-t border-line pt-2">
                <button
                  type="button"
                  aria-expanded={showArchived}
                  className="w-full flex items-center justify-between px-3 h-10 text-[13px] text-muted hover:text-ink"
                  onClick={() => setShowArchived((v) => !v)}
                >
                  Zarchiwizowane ({archived.length})
                  <Icon name={showArchived ? "chevron-up" : "chevron-down"} size={16} />
                </button>
                {showArchived && (
                  <ul className="flex flex-col gap-1">
                    {archived.map((p) => (
                      <PlanItem
                        key={p.id}
                        p={p}
                        active={p.id === selectedId}
                        onSelect={() => router.replace(`${pathname}?plan=${p.id}`, { scroll: false })}
                      />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </nav>
          <div className="hidden lg:block min-w-0">
            {selectedId && (
              <PlanEditorPanel
                key={selectedId}
                id={selectedId}
                summary={items.find((p) => p.id === selectedId)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

function PlanItem({ p, active, onSelect }: { p: MyPlan; active: boolean; onSelect: () => void }) {
  const inner = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="font-semibold text-[15px]">{p.nazwa}</span>
        {p.stan === "aktywny" && <Chip tone="olive">Aktywny</Chip>}
        {p.stan === "szkic" && <Chip>Szkic</Chip>}
      </span>
      <span className="block text-muted text-[13px] mt-1">{planLine(p)}</span>
    </>
  );
  const cls = cx(
    "block w-full text-left px-3.5 py-3 rounded-[12px] border",
    active
      ? "lg:bg-raised lg:border-line-strong border-transparent"
      : "border-transparent hover:bg-raised/60",
  );
  return (
    <li>
      <Link href={`/moje-plany/${p.id}`} className={cx(cls, "lg:hidden")}>
        {inner}
      </Link>
      <button
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={onSelect}
        className={cx(cls, "hidden lg:block")}
      >
        {inner}
      </button>
    </li>
  );
}

export function PlanEditorPanel({
  id,
  summary,
  onClose,
}: {
  id: string;
  summary?: MyPlan;
  onClose?: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const user = useUser();
  const router = useRouter();
  const q = useQuery({
    queryKey: ["plan", id],
    queryFn: ({ signal }) => api.get<{ plan: PlanDTO }>(`/api/plans/${id}`, signal),
  });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <LoadingBlock rows={5} />;
  const plan = q.data.plan;
  return (
    <div className="flex flex-col gap-4">
      {summary && summary.stan !== "zarchiwizowany" && (
        <div className="flex flex-wrap items-center justify-between gap-3 card px-5 py-3.5">
          <p className="text-[14px] text-muted">
            {summary.stan === "aktywny" ? (
              <>
                <span className="text-lime font-semibold">Aktywny</span> · tydzień {summary.biezacy_tydzien} z{" "}
                {summary.liczba_tygodni}
              </>
            ) : summary.status === "szkic" ? (
              "Szkic – zapisz jako gotowy, aby aktywować."
            ) : (
              "Plan nieaktywny."
            )}
          </p>
          <ActivationButton plan={summary} size="sm" />
        </div>
      )}
      <PlanEditor
        key={plan.wersja}
        initial={plan}
        headerActions={<PlanIconActions plan={plan} onDeleted={() => router.replace("/moje-plany")} />}
        activeNote={
          summary?.stan === "aktywny"
            ? "Zmiany w aktywnym planie obowiązują od następnego treningu. Historia i rozpoczęty trening nie zmieniają się."
            : null
        }
        onCancel={onClose}
        onSave={async (input) => {
          const r = await api.put<{ plan: PlanDTO }>(`/api/plans/${id}`, input);
          qc.setQueryData(["plan", id], { plan: r.plan });
          void qc.invalidateQueries({ queryKey: ["plans"] });
          void qc.invalidateQueries({ queryKey: ["dashboard"] });
          void refreshPackage(user.id);
          toast("Plan zapisany");
        }}
      />
    </div>
  );
}
