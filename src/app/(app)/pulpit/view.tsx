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
  const tz = user.strefa_czasowa;
  const day = d?.realizacja?.dni.find((x) => x.id === d.realizacja?.nastepny_dzien_id) ?? null;
  const startHref = d?.aktywny_trening ? "/trening" : day ? `/trening?dzien=${day.id}` : "/trening";
  const startLabel = d?.aktywny_trening ? "Wróć do treningu" : "Rozpocznij trening";

  return (
    <>
      <AppHeader
        eyebrow={formatLongDay(today, tz)}
        title={`Cześć, ${first}`}
        actions={
          <span className="hidden lg:inline-flex">
            <ButtonLink href={startHref} icon="play">
              {startLabel}
            </ButtonLink>
          </span>
        }
      />
      {q.isError && !d ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d ? (
        <div className="grid lg:grid-cols-2 gap-6" role="status" aria-label="Ładowanie pulpitu">
          <Skeleton className="h-[320px]" />
          <Skeleton className="h-[200px]" />
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:gap-6">
          {/* Mobile: karta „dzisiaj” na górze */}
          <div className="lg:hidden">
            <TodayMobile d={d} startHref={startHref} startLabel={startLabel} />
          </div>
          <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 items-start">
            <div className="hidden lg:block">
              <TodayDesktop d={d} startHref={startHref} />
            </div>
            <div className="flex flex-col gap-3">
              <MobileLink href="/moje-plany" label="Moje plany" count={d.liczba_planow} />
              <MobileLink href="/gotowe-plany" label="Gotowe plany" />
              <MobileLink href="/cwiczenia" label="Baza ćwiczeń" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function TodayDesktop({ d, startHref }: { d: Dashboard; startHref: string }) {
  const r = d.realizacja;
  const day = r?.dni.find((x) => x.id === r.nastepny_dzien_id) ?? null;
  if (d.aktywny_trening)
    return (
      <Card className="p-6">
        <p className="text-muted text-[13px]">Trening w toku</p>
        <h2 className="text-[22px] font-bold mt-1">{d.aktywny_trening.tytul}</h2>
        <p className="text-muted mt-2 text-[14px]">
          Masz rozpoczęty trening – dokończ go lub zakończ, zanim zaczniesz kolejny.
        </p>
        <div className="mt-6">
          <ButtonLink href="/trening" icon="play">
            Wróć do treningu
          </ButtonLink>
        </div>
      </Card>
    );
  if (!r || !day)
    return (
      <Card className="p-6">
        <EmptyState
          icon="layout"
          title={r ? "Wszystkie dni tygodnia wykonane" : "Nie masz aktywnego planu"}
          action={
            <div className="flex flex-wrap gap-2.5 justify-center">
              <ButtonLink href="/trening" icon="play">
                Trening dowolny
              </ButtonLink>
              <ButtonLink href={r ? `/moje-plany/${r.plan_id}` : "/gotowe-plany"} variant="secondary">
                {r ? "Zobacz plan" : "Wybierz plan"}
              </ButtonLink>
            </div>
          }
        >
          {r
            ? "Kolejny tydzień zacznie się po zaliczeniu wszystkich dni."
            : "Wybierz gotowy plan lub stwórz własny – pokażemy tu trening na dziś."}
        </EmptyState>
      </Card>
    );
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
        <ButtonLink href={startHref}>Start</ButtonLink>
        <ButtonLink href={`/moje-plany/${r.plan_id}/edycja`} variant="secondary">
          Edytuj plan
        </ButtonLink>
      </div>
    </Card>
  );
}

function TodayMobile({ d, startHref, startLabel }: { d: Dashboard; startHref: string; startLabel: string }) {
  const r = d.realizacja;
  const day = r?.dni.find((x) => x.id === r.nastepny_dzien_id) ?? null;
  const sets = day?.cwiczenia.reduce((a, c) => a + c.cel.serie, 0) ?? 0;
  return (
    <section className="rounded-[18px] border border-lime/25 bg-lime-soft/60 p-5">
      {d.aktywny_trening ? (
        <>
          <p className="text-muted text-[14px]">Trening w toku</p>
          <h2 className="text-[22px] font-bold mt-1.5">{d.aktywny_trening.tytul}</h2>
        </>
      ) : day && r ? (
        <>
          <p className="text-muted text-[14px]">Dzisiaj wg planu · {r.plan_nazwa}</p>
          <h2 className="text-[22px] font-bold mt-1.5">{day.nazwa}</h2>
          <p className="text-muted mt-2 text-[15px]">
            {day.cwiczenia.length} {plural(day.cwiczenia.length, "ćwiczenie", "ćwiczenia", "ćwiczeń")} ·{" "}
            {sets} {plural(sets, "seria", "serie", "serii")} · ok. {day.szacowany_czas_min} min
          </p>
        </>
      ) : (
        <>
          <p className="text-muted text-[14px]">{r ? r.plan_nazwa : "Brak aktywnego planu"}</p>
          <h2 className="text-[22px] font-bold mt-1.5">{r ? "Tydzień zaliczony" : "Trening dowolny"}</h2>
          <p className="text-muted mt-2 text-[15px]">
            {r ? "Możesz zrobić trening dowolny." : "Dobierz ćwiczenia na bieżąco albo wybierz plan."}
          </p>
        </>
      )}
      <ButtonLink href={startHref} icon="play" size="lg" block className="mt-5">
        {startLabel}
      </ButtonLink>
    </section>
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
