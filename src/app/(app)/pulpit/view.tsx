"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import { ButtonLink, Card, Chip, EmptyState, ErrorState, Icon, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatLongDay, plural } from "@/lib/format";
import { targetText } from "@/lib/target";
import type { Dashboard } from "@/lib/types";

export function DashboardView() {
  const user = useUser();
  const q = useQuery({
    queryKey: ["dashboard"],
    queryFn: ({ signal }) => api.get<Dashboard>("/api/dashboard", signal),
  });
  const first = user.nazwa_wyswietlana.split(/\s+/)[0];
  const d = q.data;
  const today = d?.teraz ?? new Date().toISOString();

  return (
    <>
      <AppHeader eyebrow={formatLongDay(today, user.strefa_czasowa)} title={`Cześć, ${first}`} />
      {q.isError && !d ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d ? (
        <div className="grid lg:grid-cols-2 gap-6" role="status" aria-label="Ładowanie pulpitu">
          <Skeleton className="h-[320px]" />
          <Skeleton className="h-[200px]" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 items-start">
          <TodayPlan d={d} />
          <div className="flex flex-col gap-3">
            <MobileLink href="/moje-plany" label="Moje plany" count={d.liczba_planow} />
            <MobileLink href="/gotowe-plany" label="Gotowe plany" />
            <MobileLink href="/cwiczenia" label="Baza ćwiczeń" />
          </div>
        </div>
      )}
    </>
  );
}

/** Kolejny dzień aktywnego planu (albo zachęta do wyboru planu). */
function TodayPlan({ d }: { d: Dashboard }) {
  const r = d.realizacja;
  const day = r?.dni.find((x) => x.id === r.nastepny_dzien_id) ?? null;
  if (!r || !day)
    return (
      <Card className="p-6">
        <EmptyState
          icon="layout"
          title={r ? "Wszystkie dni tygodnia wykonane" : "Nie masz aktywnego planu"}
          action={
            <ButtonLink href={r ? `/moje-plany/${r.plan_id}` : "/gotowe-plany"} variant="secondary">
              {r ? "Zobacz plan" : "Wybierz plan"}
            </ButtonLink>
          }
        >
          {r
            ? "Kolejny tydzień zacznie się po zaliczeniu wszystkich dni."
            : "Wybierz gotowy plan lub stwórz własny – pokażemy tu trening na dziś."}
        </EmptyState>
      </Card>
    );
  const sets = day.cwiczenia.reduce((a, c) => a + c.cel.serie, 0);
  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted text-[13px]">
            Dzisiaj wg planu · {r.plan_nazwa}
            <span className="text-faint">
              {" "}
              · tydz. {r.biezacy_tydzien}/{r.liczba_tygodni}
            </span>
          </p>
          <h2 className="text-[22px] font-bold mt-1">{day.nazwa}</h2>
          <p className="text-muted mt-1 text-[14px]">
            {day.cwiczenia.length} {plural(day.cwiczenia.length, "ćwiczenie", "ćwiczenia", "ćwiczeń")} ·{" "}
            {sets} {plural(sets, "seria", "serie", "serii")}
          </p>
        </div>
        <Chip>ok. {day.szacowany_czas_min} min</Chip>
      </div>
      <ul className="mt-4 divide-y divide-line">
        {day.cwiczenia.map((c) => (
          <li
            key={c.cwiczenie_planu_id}
            className="flex items-center justify-between gap-4 py-3.5 text-[15px]"
          >
            <span className="min-w-0 truncate">{c.nazwa}</span>
            <span className="text-muted whitespace-nowrap">
              {targetText(c.cel, c.typ_pomiaru, c.tryb_obciazenia)}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2.5 mt-5">
        <ButtonLink href={`/moje-plany/${r.plan_id}/edycja`} variant="secondary">
          Edytuj plan
        </ButtonLink>
      </div>
    </Card>
  );
}

function MobileLink({ href, label, count }: { href: string; label: string; count?: number }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-[16px] bg-raised px-5 h-[68px] font-semibold text-[17px]"
    >
      {label}
      <span className="flex items-center gap-3 text-muted font-normal">
        {count !== undefined && count}
        <Icon name="chevron-right" size={20} />
      </span>
    </Link>
  );
}
