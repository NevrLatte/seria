"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppHeader } from "@/components/layout/app-shell";
import { Card, Chip, EmptyState, ErrorState, FilterPill, Skeleton, cx } from "@/components/ui";
import { PlanDaysPreview } from "@/features/plans/preview";
import { TemplateActions } from "@/features/plans/template-actions";
import { api } from "@/lib/api";
import { CEL_LABEL, POZIOM_LABEL } from "@/lib/format";
import type { TemplateItem } from "@/lib/types";

const GOALS = [
  { v: null, l: "Wszystkie" },
  { v: "sila", l: "Siła" },
  { v: "hipertrofia", l: "Hipertrofia" },
  { v: "ogolna", l: "Ogólna sprawność" },
] as const;

export function TemplatesView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const cel = params.get("cel");
  const q = useQuery({
    queryKey: ["templates"],
    queryFn: ({ signal }) => api.get<{ items: TemplateItem[] }>("/api/templates", signal),
    staleTime: 10 * 60_000,
  });
  const items = (q.data?.items ?? []).filter((t) => !cel || t.cel === cel);
  const selectedId = params.get("plan") ?? items[0]?.id;
  const selected = items.find((t) => t.id === selectedId) ?? items[0];
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    if (k === "cel") p.delete("plan");
    router.replace(`${pathname}?${p}`, { scroll: false });
  };

  return (
    <>
      <AppHeader
        title="Gotowe plany"
        sub="Sprawdzone programy przygotowane przez trenerów. Dodaj plan i dostosuj go do siebie."
      />
      <div
        className="flex items-center gap-2 mb-6 scroll-x -mx-4 px-4 lg:mx-0 lg:px-0"
        role="group"
        aria-label="Cel planu"
      >
        <span className="text-muted text-[14px] mr-1 shrink-0">Cel</span>
        {GOALS.map((g) => (
          <FilterPill key={g.l} active={cel === g.v} onClick={() => set("cel", g.v)}>
            {g.l}
          </FilterPill>
        ))}
      </div>
      {q.isError && !q.data ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[200px]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon="layout" title="Brak planów dla tego celu" />
      ) : (
        <>
          <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (window.matchMedia("(max-width: 767px)").matches) router.push(`/gotowe-plany/${t.id}`);
                    else set("plan", t.id);
                  }}
                  aria-pressed={selected?.id === t.id}
                  className={cx(
                    "card w-full text-left p-5 transition-colors",
                    selected?.id === t.id
                      ? "md:border-lime md:border-2 md:p-[19px]"
                      : "hover:border-line-strong",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <Chip tone="olive">{CEL_LABEL[t.cel]}</Chip>
                    <Chip>{POZIOM_LABEL[t.poziom]}</Chip>
                  </span>
                  <span className="block text-[20px] font-bold mt-3">{t.nazwa}</span>
                  {t.opis && (
                    <span className="block text-muted text-[14px] mt-2 leading-relaxed">{t.opis}</span>
                  )}
                  <span className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-line">
                    <Stat v={`${t.dni_w_tygodniu}×`} l="w tygodniu" />
                    <Stat v={t.liczba_tygodni} l="tygodni" />
                    <Stat v={t.szacowany_czas_min ?? "—"} l="min / trening" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <Card className="hidden md:block p-6 mt-6">
              <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                <div>
                  <p className="text-muted text-[13px]">Podgląd planu</p>
                  <h2 className="text-[24px] font-bold">{selected.nazwa}</h2>
                </div>
                <TemplateActions id={selected.id} />
              </div>
              <PlanDaysPreview key={selected.id} plan={selected} />
            </Card>
          )}
        </>
      )}
    </>
  );
}

function Stat({ v, l }: { v: React.ReactNode; l: string }) {
  return (
    <span>
      <span className="num block text-[22px] leading-none">{v}</span>
      <span className="block text-muted text-[12px] mt-1">{l}</span>
    </span>
  );
}
