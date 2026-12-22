"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import {
  Button,
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  Select,
  Skeleton,
  cx,
  useToast,
} from "@/components/ui";
import {
  MonthCalendar,
  RepeatButton,
  WorkoutDetailSkeleton,
  WorkoutExerciseLines,
  WorkoutHead,
  monthKeyOf,
  useCalendar,
  useWorkoutDetail,
} from "@/features/history/shared";
import { api, downloadFile, errorMessage } from "@/lib/api";
import {
  formatDate,
  formatDayMonthLong,
  formatDurationMin,
  formatLoad,
  formatSeconds,
  formatShortDay,
  formatTime,
  formatTons,
  plural,
} from "@/lib/format";
import { addDaysTz, dayKey, fromDayKey, weekStart } from "@/lib/time";
import type { HistoryItem, HistoryList, HistoryPlans } from "@/lib/types";

function prText(pr: NonNullable<HistoryItem["pr"]>) {
  if (pr.czas_s !== null && pr.ciezar_kg === null) return `${pr.cwiczenie} ${formatSeconds(pr.czas_s)}`;
  const load = pr.ciezar_kg !== null ? ` · ${formatLoad(pr.ciezar_kg, pr.tryb_obciazenia)}` : "";
  return `${pr.cwiczenie} ${pr.powtorzenia ?? "—"}${load}`;
}

export function HistoryView() {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const plan = params.get("plan") ?? "";
  const dzien = params.get("dzien");
  const strona = Number(params.get("strona") ?? "1") || 1;
  const selectedParam = params.get("t");
  const [month, setMonth] = useState(() => monthKeyOf(dzien ? fromDayKey(dzien, tz) : new Date(), tz));
  const [calOpen, setCalOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const setParams = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const qs = new URLSearchParams();
  if (plan) qs.set("plan", plan);
  if (dzien) qs.set("dzien", dzien);
  if (strona > 1) qs.set("strona", String(strona));
  qs.set("status", "wszystkie");
  const list = useQuery({
    queryKey: ["history", "list", plan, dzien, strona],
    queryFn: ({ signal }) => api.get<HistoryList>(`/api/history?${qs.toString()}`, signal),
    placeholderData: keepPreviousData,
  });
  const plans = useQuery({
    queryKey: ["history", "plans"],
    queryFn: ({ signal }) => api.get<{ items: HistoryPlans }>("/api/history/plans", signal),
  });
  const items = list.data?.items ?? [];
  const selected =
    selectedParam && items.some((i) => i.id === selectedParam) ? selectedParam : (items[0]?.id ?? null);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const p = new URLSearchParams();
      if (plan) p.set("plan", plan);
      p.set("status", "wszystkie");
      await downloadFile(`/api/history/export?${p.toString()}`, "seria-treningi.csv");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setExporting(false);
    }
  };

  const first = list.data?.pierwszy_trening;
  const total = list.data?.total ?? 0;
  const sub = list.data
    ? dzien
      ? `${total} ${plural(total, "trening", "treningi", "treningów")} · ${formatDayMonthLong(fromDayKey(dzien, tz), tz)}`
      : first
        ? `${total} ${plural(total, "trening", "treningi", "treningów")} od ${formatDayMonthLong(first, tz)}${new Date(first).getFullYear() !== new Date().getFullYear() ? ` ${new Date(first).getFullYear()}` : ""}`
        : "Brak zapisanych treningów"
    : " ";

  const planSelect = (
    <Select
      aria-label="Plan"
      wrapClass="min-w-[200px]"
      value={plan}
      onChange={(e) => setParams({ plan: e.target.value || null, strona: null, t: null })}
    >
      <option value="">Wszystkie plany</option>
      {(plans.data?.items ?? []).map((p) => (
        <option key={p.id} value={p.id}>
          {p.nazwa}
        </option>
      ))}
      <option value="dowolne">Treningi dowolne</option>
    </Select>
  );

  const selectDay = (d: string | null) => setParams({ dzien: d, strona: null, t: null });

  return (
    <>
      <AppHeader
        title={
          <>
            <span className="lg:hidden">Historia</span>
            <span className="hidden lg:inline">Historia treningów</span>
          </>
        }
        sub={sub}
        actions={
          <>
            <div className="hidden lg:flex items-center gap-3">
              <span className="text-muted text-[14px]">Plan</span>
              {planSelect}
              <Button variant="secondary" onClick={exportCsv} loading={exporting} icon="download">
                Eksport CSV
              </Button>
            </div>
          </>
        }
      />

      {/* Mobile: pasek tygodnia lub pełny kalendarz */}
      <div className="lg:hidden mb-4 space-y-3">
        {calOpen ? (
          <Card className="p-4">
            <div className="flex justify-end -mt-1 mb-2">
              <button
                type="button"
                className="text-lime font-semibold text-[15px] py-1"
                aria-expanded
                onClick={() => setCalOpen(false)}
              >
                Tydzień
              </button>
            </div>
            <MonthCalendar
              month={month}
              onMonth={setMonth}
              selected={dzien}
              onSelect={(d) => {
                selectDay(d);
                if (d) setCalOpen(false);
              }}
            />
          </Card>
        ) : (
          <WeekStrip selected={dzien} onSelect={selectDay} onCalendar={() => setCalOpen(true)} />
        )}
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">{planSelect}</div>
          <Button
            variant="secondary"
            onClick={exportCsv}
            loading={exporting}
            icon="download"
            aria-label="Eksport CSV"
          >
            CSV
          </Button>
        </div>
      </div>

      {dzien && (
        <div className="mb-4 flex items-center gap-2">
          <Chip tone="lime">Dzień: {formatShortDay(fromDayKey(dzien, tz), tz)}</Chip>
          <button
            type="button"
            className="text-muted hover:text-ink text-[13px] underline"
            onClick={() => selectDay(null)}
          >
            Pokaż wszystkie
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
        <Card className="p-5 hidden lg:block">
          <MonthCalendar month={month} onMonth={setMonth} selected={dzien} onSelect={selectDay} />
        </Card>

        <div className="min-w-0 space-y-5">
          {list.isError && !list.data ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : !list.data ? (
            <Card className="p-5 space-y-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </Card>
          ) : items.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon="history"
                title={dzien || plan ? "Brak treningów dla wybranych filtrów" : "Nie masz jeszcze treningów"}
                action={
                  dzien || plan ? (
                    <Button
                      variant="secondary"
                      onClick={() => setParams({ dzien: null, plan: null, strona: null })}
                    >
                      Wyczyść filtry
                    </Button>
                  ) : (
                    <ButtonLink href="/trening" icon="play">
                      Rozpocznij trening
                    </ButtonLink>
                  )
                }
              >
                Zakończone treningi pojawią się tutaj razem z czasem, liczbą serii i objętością.
              </EmptyState>
            </Card>
          ) : (
            <>
              {/* Desktop: tabela */}
              <Card className="hidden lg:block p-2 max-h-[452px] overflow-auto">
                <table className="w-full text-[14px]">
                  <caption className="sr-only">Lista treningów</caption>
                  <thead>
                    <tr className="text-left text-muted text-[12px] uppercase tracking-wide sticky top-0 bg-card z-[1]">
                      <th scope="col" className="font-semibold px-4 py-3">
                        Data
                      </th>
                      <th scope="col" className="font-semibold px-4 py-3">
                        Trening
                      </th>
                      <th scope="col" className="font-semibold px-4 py-3">
                        Czas
                      </th>
                      <th scope="col" className="font-semibold px-4 py-3">
                        Serie
                      </th>
                      <th scope="col" className="font-semibold px-4 py-3">
                        Objętość
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((w) => {
                      const sel = w.id === selected;
                      return (
                        <tr
                          key={w.id}
                          onClick={() => setParams({ t: w.id })}
                          className={cx(
                            "cursor-pointer transition-colors [&>td]:py-4 [&>td]:px-4",
                            sel
                              ? "outline-2 -outline-offset-2 outline-lime rounded-[12px] bg-raised/50"
                              : "hover:bg-raised/60",
                          )}
                        >
                          <td className="font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              className="text-left"
                              aria-pressed={sel}
                              onClick={(e) => {
                                e.stopPropagation();
                                setParams({ t: w.id });
                              }}
                            >
                              {formatShortDay(w.rozpoczeto, tz)}
                            </button>
                          </td>
                          <td>
                            <span className="inline-flex items-center gap-2 flex-wrap">
                              {w.tytul}
                              {w.pr && <Chip tone="orange">PR</Chip>}
                              {w.status === "przerwany" && <Chip tone="outline">przerwany</Chip>}
                            </span>
                          </td>
                          <td className="text-muted whitespace-nowrap">{formatDurationMin(w.czas_ms)}</td>
                          <td className="text-muted">{w.serie}</td>
                          <td className="font-semibold whitespace-nowrap">{formatTons(w.objetosc)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>

              {/* Mobile: karty */}
              <ul className="lg:hidden space-y-3">
                {items.map((w) => (
                  <li key={w.id}>
                    <Link href={`/historia/${w.id}`} className="card block p-5 hover:border-line-strong">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted text-[14px]">
                          {formatShortDay(w.rozpoczeto, tz)} · {formatTime(w.rozpoczeto, tz)}
                        </span>
                        {w.pr ? (
                          <Chip tone="orange">PR</Chip>
                        ) : w.status === "przerwany" ? (
                          <Chip tone="outline">przerwany</Chip>
                        ) : null}
                      </div>
                      <h2 className="text-[20px] font-bold mt-1">{w.tytul}</h2>
                      {w.pr && <p className="text-muted text-[14px] mt-1">{prText(w.pr)} — nowy rekord</p>}
                      <dl className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-line">
                        <MiniStat label="czas" value={formatDurationMin(w.czas_ms)} />
                        <MiniStat label="objętość" value={formatTons(w.objetosc)} />
                        <MiniStat label="serie" value={String(w.serie)} />
                      </dl>
                    </Link>
                  </li>
                ))}
              </ul>

              {list.data.stron > 1 && (
                <nav className="flex items-center justify-between gap-3" aria-label="Strony historii">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="chevron-left"
                    disabled={strona <= 1}
                    onClick={() => setParams({ strona: strona > 2 ? String(strona - 1) : null, t: null })}
                  >
                    Nowsze
                  </Button>
                  <span className="text-muted text-[13px]">
                    Strona {list.data.strona} z {list.data.stron}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    iconRight="chevron-right"
                    disabled={strona >= list.data.stron}
                    onClick={() => setParams({ strona: String(strona + 1), t: null })}
                  >
                    Starsze
                  </Button>
                </nav>
              )}

              {selected && (
                <Card className="hidden lg:block p-5 lg:p-6">
                  <SelectedDetail id={selected} />
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="num text-[22px] leading-none">{value}</dd>
      <dt className="text-muted text-[12px] mt-1">{label}</dt>
    </div>
  );
}

function SelectedDetail({ id }: { id: string }) {
  const q = useWorkoutDetail(id);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <WorkoutDetailSkeleton />;
  const w = q.data;
  return (
    <>
      <WorkoutHead
        w={w}
        actions={
          <>
            <RepeatButton w={w} />
            <ButtonLink href={`/historia/${w.id}?edycja=1`} variant="secondary" icon="pencil">
              Edytuj
            </ButtonLink>
          </>
        }
      />
      <WorkoutExerciseLines w={w} />
      <div className="mt-3 text-right">
        <Link href={`/historia/${w.id}`} className="text-lime text-[14px] hover:underline">
          Szczegóły serii →
        </Link>
      </div>
    </>
  );
}

function WeekStrip({
  selected,
  onSelect,
  onCalendar,
}: {
  selected: string | null;
  onSelect: (d: string | null) => void;
  onCalendar: () => void;
}) {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const [anchor, setAnchor] = useState(() => weekStart(selected ? fromDayKey(selected, tz) : new Date(), tz));
  const days = Array.from({ length: 7 }, (_, i) => addDaysTz(anchor, i, tz));
  const m1 = monthKeyOf(days[0], tz);
  const m2 = monthKeyOf(days[6], tz);
  const c1 = useCalendar(m1);
  const c2 = useCalendar(m2);
  const has = new Set([...(c1.data?.dni ?? []), ...(m2 !== m1 ? (c2.data?.dni ?? []) : [])]);
  const today = dayKey(new Date(), tz);
  const count = days.filter((d) => has.has(dayKey(d, tz))).length;
  const range = `${formatDate(days[0], tz).replace(/ \d{4}$/, "")} – ${formatDate(days[6], tz).replace(/ \d{4}$/, "")}`;
  const WD = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];
  return (
    <div>
      <div className="flex items-center gap-1 mb-2">
        <button
          type="button"
          aria-label="Poprzedni tydzień"
          onClick={() => setAnchor(addDaysTz(anchor, -7, tz))}
          className="w-9 h-9 -ml-2 inline-flex items-center justify-center text-muted hover:text-ink"
        >
          <Icon name="chevron-left" size={18} />
        </button>
        <p className="text-muted text-[14px] min-w-0">
          {range} · {count} {plural(count, "dzień", "dni", "dni")}
        </p>
        <button
          type="button"
          aria-label="Następny tydzień"
          onClick={() => setAnchor(addDaysTz(anchor, 7, tz))}
          className="w-9 h-9 inline-flex items-center justify-center text-muted hover:text-ink"
        >
          <Icon name="chevron-right" size={18} />
        </button>
        <button
          type="button"
          className="ml-auto text-lime font-semibold text-[15px] py-2"
          onClick={onCalendar}
        >
          Kalendarz
        </button>
      </div>
      <div className="grid grid-cols-7 gap-2" role="group" aria-label="Dni tygodnia">
        {days.map((d, i) => {
          const k = dayKey(d, tz);
          const on = has.has(k);
          const sel = selected === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={sel}
              aria-label={`${formatShortDay(d, tz)}${on ? ", trening" : ""}`}
              onClick={() => onSelect(sel ? null : k)}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="text-muted text-[12px]">{WD[i]}</span>
              <span
                className={cx(
                  "w-full h-12 rounded-[12px] inline-flex items-center justify-center num text-[18px]",
                  on ? "bg-lime text-lime-ink font-bold" : "bg-raised",
                  k === today && !on && "ring-2 ring-ink/80",
                  sel && "outline-2 outline-offset-2 outline-lime",
                )}
              >
                {tzDay(d, tz)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function tzDay(d: Date, tz: string) {
  return Number(dayKey(d, tz).slice(8));
}
