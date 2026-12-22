"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import { ButtonLink, Card, Chip, EmptyState, ErrorState, Icon, Skeleton, StatCard } from "@/components/ui";
import { api } from "@/lib/api";
import {
  formatDayMonth,
  formatDayMonthLong,
  formatDurationMin,
  formatLoad,
  formatLongDay,
  formatNumber,
  formatSeconds,
  formatShortDay,
  formatTons,
  formatVolume,
  monthLocative,
  plural,
} from "@/lib/format";
import { targetText } from "@/lib/target";
import type { Dashboard } from "@/lib/types";

const MONTH_NAME_LOC = (i: number) => monthLocative(i);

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
        <DashboardSkeleton />
      ) : (
        <div className="flex flex-col gap-4 lg:gap-6">
          {/* Mobile: karta „dzisiaj” na górze */}
          <div className="lg:hidden">
            <TodayMobile d={d} startHref={startHref} startLabel={startLabel} />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
            <StatCard
              label={
                <>
                  <span className="lg:hidden">W {MONTH_NAME_LOC(d.miesiac_indeks)}</span>
                  <span className="hidden lg:inline">Treningi w {MONTH_NAME_LOC(d.miesiac_indeks)}</span>
                </>
              }
              value={d.treningi_miesiac}
              tone={d.treningi_miesiac - d.treningi_poprzedni_okres > 0 ? "lime" : undefined}
              sub={
                <>
                  <span className="lg:hidden text-muted">
                    {plural(d.treningi_miesiac, "trening", "treningi", "treningów")}
                  </span>
                  <span className="hidden lg:inline">
                    {diffText(d.treningi_miesiac - d.treningi_poprzedni_okres, d.miesiac_indeks)}
                  </span>
                </>
              }
            />
            <StatCard
              label={
                <>
                  <span className="lg:hidden">Objętość · 7 dni</span>
                  <span className="hidden lg:inline">Objętość · ostatnie 7 dni</span>
                </>
              }
              value={formatTons(d.objetosc_7d)}
              sub={
                <>
                  <span className="lg:hidden">ostatnie 7 dni</span>
                  <span className="hidden lg:inline">kg × powtórzenia, wszystkie serie</span>
                </>
              }
            />
            <StatCard
              label="Cel tygodnia"
              value={`${d.cel_tygodnia.wykonane} / ${d.cel_tygodnia.cel}`}
              sub={goalText(d.cel_tygodnia.wykonane, d.cel_tygodnia.cel)}
            />
            <StatCard
              label="Rekordy · 30 dni"
              value={d.rekordy_30d.liczba}
              tone="orange"
              sub={
                d.rekordy_30d.ostatni
                  ? `ostatni: ${shortName(d.rekordy_30d.ostatni.cwiczenie.nazwa)} ${recordValue(d.rekordy_30d.ostatni, true)}`
                  : "brak w tym okresie"
              }
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 items-start">
            <div className="hidden lg:block">
              <TodayDesktop d={d} startHref={startHref} />
            </div>
            <WeeklyVolume d={d} tz={tz} />
          </div>

          {/* Mobile: skróty */}
          <div className="lg:hidden flex flex-col gap-3">
            <MobileLink href="/moje-plany" label="Moje plany" count={d.liczba_planow} />
            <MobileLink href="/gotowe-plany" label="Gotowe plany" />
            {d.ostatnie_rekordy[0] && (
              <Link href="/postepy" className="card px-5 py-4 flex items-center gap-4">
                <span className="num text-[30px] text-orange whitespace-nowrap">
                  {recordValue(d.ostatnie_rekordy[0])}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold truncate">
                    Nowy rekord: {shortName(d.ostatnie_rekordy[0].cwiczenie.nazwa)}
                  </span>
                  <span className="block text-muted text-[14px]">{recordSub(d.ostatnie_rekordy[0], tz)}</span>
                </span>
              </Link>
            )}
          </div>

          <div className="hidden lg:grid lg:grid-cols-2 gap-6 items-start">
            <RecentWorkouts d={d} tz={tz} />
            <NewRecords d={d} tz={tz} />
          </div>
          <div className="lg:hidden">
            <RecentWorkouts d={d} tz={tz} />
          </div>
        </div>
      )}
    </>
  );
}

function diffText(diff: number, monthIdx: number) {
  const prev = MONTH_NAME_LOC((monthIdx + 11) % 12);
  if (diff === 0) return `tyle samo co w ${prev}`;
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs. ten sam okres w ${prev}`;
}

function goalText(done: number, goal: number) {
  const left = goal - done;
  if (left <= 0) return "cel osiągnięty";
  return `${left} ${plural(left, "trening", "treningi", "treningów")} do celu`;
}

/** „Przysiad ze sztangą” → „przysiad” (krótka forma w kafelkach) */
function shortName(n: string) {
  const w = n.split(" ")[0];
  return w.charAt(0).toLowerCase() + w.slice(1);
}

type Rec = Dashboard["ostatnie_rekordy"][number];
function recordValue(r: Rec | NonNullable<Dashboard["rekordy_30d"]["ostatni"]>, withUnit = true) {
  if (r.cwiczenie.typ_pomiaru === "czas") return formatSeconds(r.czas_s);
  if (r.cwiczenie.typ_pomiaru === "powtorzenia") return `${r.powtorzenia} powt.`;
  return withUnit ? formatLoad(r.ciezar_kg, r.cwiczenie.tryb_obciazenia) : formatNumber(r.ciezar_kg ?? 0);
}
function recordSub(r: Rec, tz: string) {
  const reps =
    r.cwiczenie.typ_pomiaru === "ciezar_powtorzenia" && r.powtorzenia ? `${r.powtorzenia} powt. · ` : "";
  return `${reps}${formatDayMonthLong(r.ustanowiono, tz)}`;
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

function WeeklyVolume({ d, tz }: { d: Dashboard; tz: string }) {
  const weeks = d.objetosc_tygodniowa;
  const max = Math.max(1, ...weeks.map((w) => w.objetosc));
  const last = weeks[weeks.length - 1];
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-bold">Objętość tygodniowa</h2>
        <Link href="/postepy" className="text-lime text-[14px] hover:underline">
          Postępy →
        </Link>
      </div>
      <figure className="mt-5">
        <div
          className="relative h-[180px] flex items-end gap-2.5 sm:gap-3 px-1"
          role="img"
          aria-label={`Objętość w ostatnich 8 tygodniach, bieżący tydzień ${formatTons(last.objetosc)}`}
        >
          <div className="absolute inset-x-0 top-0 border-t border-line/70" aria-hidden />
          <div className="absolute inset-x-0 top-1/2 border-t border-line/50" aria-hidden />
          {weeks.map((w, i) => {
            const h = w.objetosc > 0 ? Math.max(6, (w.objetosc / max) * 100) : 2;
            const isLast = i === weeks.length - 1;
            return (
              <div key={w.tydzien} className="relative flex-1 h-full flex items-end group">
                <div
                  className={`w-full rounded-[4px] ${isLast ? "bg-lime" : "bg-[#3a3f44] group-hover:bg-[#4a5056]"}`}
                  style={{ height: `${h}%` }}
                  title={`${formatDayMonth(w.tydzien, tz)}: ${formatVolume(w.objetosc)} · ${w.treningi} ${plural(w.treningi, "trening", "treningi", "treningów")}`}
                />
              </div>
            );
          })}
        </div>
        <figcaption className="flex justify-between mt-3 text-[13px]">
          <span className="text-muted">{formatDayMonth(weeks[0].tydzien, tz)}</span>
          <span>
            {rangeShort(last.tydzien, last.koniec, tz)} · {formatTons(last.objetosc)}
          </span>
        </figcaption>
        <table className="sr-only">
          <caption>Objętość tygodniowa</caption>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.tydzien}>
                <th>{formatDayMonth(w.tydzien, tz)}</th>
                <td>{formatVolume(w.objetosc)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figure>
    </Card>
  );
}

function rangeShort(a: string, b: string, tz: string) {
  const fa = formatDayMonth(a, tz);
  const fb = formatDayMonth(b, tz);
  const [da, ma] = fa.split(" ");
  const [db, mb] = fb.split(" ");
  return ma === mb ? `${da}–${db} ${mb}` : `${fa} – ${fb}`;
}

function RecentWorkouts({ d, tz }: { d: Dashboard; tz: string }) {
  return (
    <Card className="p-5 lg:p-6">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-[18px] font-bold">Ostatnie treningi</h2>
        <Link href="/historia" className="text-lime text-[14px] hover:underline">
          Cała historia →
        </Link>
      </div>
      {d.ostatnie_treningi.length === 0 ? (
        <EmptyState icon="history" title="Jeszcze nic tu nie ma">
          Twój pierwszy ukończony trening pojawi się w tym miejscu.
        </EmptyState>
      ) : (
        <table className="w-full text-[14px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[0.08em] text-muted">
              <th className="py-3 font-semibold">Data</th>
              <th className="py-3 font-semibold">Trening</th>
              <th className="py-3 font-semibold hidden sm:table-cell">Czas</th>
              <th className="py-3 font-semibold text-right sm:text-left">Objętość</th>
            </tr>
          </thead>
          <tbody>
            {d.ostatnie_treningi.map((w) => (
              <tr key={w.id} className="border-t border-line">
                <td className="py-3.5 pr-2 whitespace-nowrap">
                  <Link href={`/historia/${w.id}`} className="hover:underline">
                    {formatShortDay(w.rozpoczeto, tz)}
                  </Link>
                </td>
                <td className="py-3.5 pr-2">
                  <span className="inline-flex items-center gap-2">
                    <span className="truncate max-w-[150px] sm:max-w-none">{w.tytul}</span>
                    {w.pr && <Chip tone="orange">PR</Chip>}
                  </span>
                </td>
                <td className="py-3.5 pr-2 text-muted hidden sm:table-cell whitespace-nowrap">
                  {formatDurationMin(w.czas_ms)}
                </td>
                <td className="py-3.5 whitespace-nowrap text-right sm:text-left">
                  {formatVolume(w.objetosc)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function NewRecords({ d, tz }: { d: Dashboard; tz: string }) {
  return (
    <Card className="p-6">
      <h2 className="text-[18px] font-bold mb-4">Nowe rekordy</h2>
      {d.ostatnie_rekordy.length === 0 ? (
        <EmptyState icon="trophy" title="Brak rekordów">
          Rekordy pojawią się po pierwszych ukończonych treningach z ciężarem.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {d.ostatnie_rekordy.map((r) => (
            <li key={r.seria_id} className="rounded-[12px] bg-raised px-3 py-3 flex items-center gap-4">
              <span className="num text-[28px] text-orange w-[110px] shrink-0 whitespace-nowrap">
                {recordValue(r)}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold truncate">{r.cwiczenie.nazwa}</span>
                <span className="block text-muted text-[13px]">{recordSub(r, tz)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Ładowanie pulpitu">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[140px]" />
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <Skeleton className="h-[400px]" />
        <Skeleton className="h-[300px]" />
      </div>
    </div>
  );
}
