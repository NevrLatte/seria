"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  ErrorState,
  FilterPill,
  Select,
  Skeleton,
  StatCard,
  cx,
} from "@/components/ui";
import { MeasurementsDialog } from "@/features/progress/measurements";
import { api } from "@/lib/api";
import {
  formatDayMonth,
  formatDayMonthLong,
  formatKg,
  formatLoad,
  formatNumber,
  formatSeconds,
} from "@/lib/format";
import type { RangeKey } from "@/lib/time";
import type { Progress } from "@/lib/types";

const RANGES: { value: RangeKey; label: string; short: string }[] = [
  { value: "4t", label: "4 tyg.", short: "4 tygodnie" },
  { value: "12t", label: "12 tyg.", short: "12 tygodni" },
  { value: "6m", label: "6 mies.", short: "6 miesięcy" },
  { value: "1r", label: "Rok", short: "rok" },
];
const PILLS = 4;

function valueText(v: number | null, typ: string) {
  if (v === null) return "—";
  if (typ === "czas") return formatSeconds(v);
  if (typ === "powtorzenia") return `${v} powt.`;
  return formatKg(Math.round(v * 10) / 10, 1);
}
function setText(
  s: { ciezar_kg: number | null; powtorzenia: number | null; czas_s: number | null } | null,
  typ: string,
  tryb: string,
) {
  if (!s) return "—";
  if (typ === "czas") return formatSeconds(s.czas_s);
  if (typ === "powtorzenia")
    return `${s.powtorzenia}${s.ciezar_kg ? ` · ${formatLoad(s.ciezar_kg, tryb)}` : " powt."}`;
  const load =
    tryb === "para" && s.ciezar_kg !== null
      ? `2 × ${formatNumber(s.ciezar_kg / 2)}`
      : s.ciezar_kg !== null
        ? formatNumber(s.ciezar_kg)
        : "MC";
  return `${load} × ${s.powtorzenia}`;
}

export function ProgressView() {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const zakres = (
    RANGES.some((r) => r.value === params.get("zakres")) ? params.get("zakres") : "12t"
  ) as RangeKey;
  const cwiczenie = params.get("cwiczenie");
  const [measOpen, setMeasOpen] = useState(false);

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  const q = useQuery({
    queryKey: ["progress", zakres, cwiczenie],
    queryFn: ({ signal }) =>
      api.get<Progress>(
        `/api/progress?zakres=${zakres}${cwiczenie ? `&cwiczenie=${cwiczenie}` : ""}`,
        signal,
      ),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const range = RANGES.find((r) => r.value === zakres)!;

  const rangePills = (
    <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Zakres czasu">
      {RANGES.map((r) => (
        <FilterPill
          key={r.value}
          role="radio"
          aria-checked={r.value === zakres}
          active={r.value === zakres}
          onClick={() => setParam("zakres", r.value === "12t" ? null : r.value)}
        >
          {r.label}
        </FilterPill>
      ))}
    </div>
  );

  return (
    <>
      <AppHeader
        title="Postępy"
        sub={
          d
            ? `Ostatnie ${range.short} · ${formatDayMonthLong(d.od, tz)} – ${formatDayMonthLong(d.do, tz)}`
            : " "
        }
        actions={<div className="hidden md:block">{rangePills}</div>}
      />
      <div className="md:hidden mb-4 -mt-2">{rangePills}</div>

      {q.isError && !d ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-96 max-w-full" />
          <div className="grid md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
          <Skeleton className="h-80" />
        </div>
      ) : d.cwiczenia.length === 0 ? (
        <div className="grid gap-5">
          <Card className="p-6">
            <EmptyState
              icon="chart"
              title="Brak danych do wykresów"
              action={
                <ButtonLink href="/trening" icon="play">
                  Rozpocznij trening
                </ButtonLink>
              }
            >
              Po pierwszym ukończonym treningu zobaczysz tu szacowany 1RM, rekordy i liczbę serii na partie
              mięśniowe.
            </EmptyState>
          </Card>
          <BodyMass d={d} onAdd={() => setMeasOpen(true)} />
        </div>
      ) : (
        <ProgressBody
          d={d}
          range={range}
          onExercise={(id) => setParam("cwiczenie", id)}
          onAdd={() => setMeasOpen(true)}
          stale={q.isPlaceholderData}
        />
      )}
      <MeasurementsDialog open={measOpen} onClose={() => setMeasOpen(false)} />
    </>
  );
}

function ProgressBody({
  d,
  range,
  onExercise,
  onAdd,
  stale,
}: {
  d: Progress;
  range: (typeof RANGES)[number];
  onExercise: (id: string) => void;
  onAdd: () => void;
  stale: boolean;
}) {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const sel = d.wybrane;
  const typ = d.typ_pomiaru;
  const strength = d.cwiczenia.filter((c) => c.typ_pomiaru === "ciezar_powtorzenia");
  const pillList = (strength.length ? strength : d.cwiczenia).slice(0, PILLS);
  if (sel && !pillList.some((p) => p.id === sel.id)) pillList.push(sel);
  const rest = d.cwiczenia.filter((c) => !pillList.some((p) => p.id === c.id));
  const tryb = d.rekordy.find((r) => r.cwiczenie.id === sel?.id)?.cwiczenie.tryb_obciazenia ?? "calkowity";
  const best = d.najlepsza_seria;
  const metricLabel =
    typ === "ciezar_powtorzenia"
      ? "Szacowany 1RM (wzór Epleya)"
      : typ === "czas"
        ? "Najdłuższy czas"
        : "Najwięcej powtórzeń";
  const chartTitle =
    typ === "ciezar_powtorzenia"
      ? "Szacowany 1RM"
      : typ === "czas"
        ? "Najdłuższy czas"
        : "Najwięcej powtórzeń";
  const chart = d.wykres.map((p) => ({
    x: p.tydzien,
    y: typ === "ciezar_powtorzenia" ? Math.round(p.wartosc * 10) / 10 : p.wartosc,
  }));
  const recentCut = new Date(Date.now() - 30 * 86400_000).toISOString();
  const maxGroup = Math.max(1, ...d.serie_na_partie.map((g) => g.serie));
  const totalGroup = d.serie_na_partie.reduce((a, g) => a + g.serie, 0);

  return (
    <div className={cx("grid gap-4 lg:gap-5 transition-opacity", stale && "opacity-60")}>
      <div
        className="flex gap-2 md:flex-wrap items-center scroll-x -mx-4 px-4 md:mx-0 md:px-0 pb-1"
        role="radiogroup"
        aria-label="Ćwiczenie"
      >
        {pillList.map((c) => (
          <FilterPill
            key={c.id}
            role="radio"
            aria-checked={c.id === sel?.id}
            active={c.id === sel?.id}
            onClick={() => onExercise(c.id)}
            className="shrink-0"
          >
            {c.nazwa}
          </FilterPill>
        ))}
        {rest.length > 0 && (
          <Select
            aria-label="Inne ćwiczenie"
            wrapClass="min-w-[180px] shrink-0"
            className="h-10 text-[14px]"
            value=""
            onChange={(e) => e.target.value && onExercise(e.target.value)}
          >
            <option value="">Inne ćwiczenie…</option>
            {rest.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nazwa}
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 lg:gap-4">
        <StatCard
          className="col-span-2 md:col-span-1"
          label={metricLabel}
          value={valueText(d.aktualny, typ)}
          tone={d.zmiana !== null && d.zmiana > 0 ? "lime" : undefined}
          sub={
            d.zmiana === null
              ? "za mało danych do porównania"
              : `${d.zmiana > 0 ? "+" : d.zmiana < 0 ? "−" : "±"}${valueText(Math.abs(d.zmiana), typ)} w ${range.short === "rok" ? "ostatnim roku" : range.short}`
          }
        />
        <StatCard
          label="Najlepsza seria"
          tone="orange"
          value={best ? setText(best, typ, tryb) : "—"}
          sub={best ? formatDayMonthLong(best.at, tz) : "brak serii w tym okresie"}
        />
        <StatCard
          label={`Serie robocze · ${range.label}`}
          value={d.serie_robocze}
          sub={`średnio ${formatNumber(d.serie_na_tydzien, 1)} na tydzień`}
        />
      </div>

      <Card className="p-5 lg:p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <h2 className="text-[18px] font-bold">
            {chartTitle} — {sel?.nazwa}
          </h2>
          <span className="text-muted text-[13px] whitespace-nowrap">tygodniowe maksimum</span>
        </div>
        {chart.length === 0 ? (
          <p className="text-muted text-[14px] py-16 text-center">
            Brak serii roboczych tego ćwiczenia w wybranym okresie.
          </p>
        ) : (
          <>
            <div className="h-[260px] -ml-2" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis
                    dataKey="x"
                    tickFormatter={(v: string) => formatDayMonth(v, tz)}
                    tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={40}
                  />
                  <YAxis
                    width={44}
                    domain={["auto", "auto"]}
                    tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatNumber(v, 1)}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--color-line-strong)" }}
                    contentStyle={{
                      background: "var(--color-raised)",
                      border: "1px solid var(--color-line-strong)",
                      borderRadius: 12,
                      color: "var(--color-ink)",
                    }}
                    labelFormatter={(v) => `Tydzień od ${formatDayMonth(String(v), tz)}`}
                    formatter={(v) => [valueText(Number(v), typ), chartTitle]}
                  />
                  <Line
                    type="linear"
                    dataKey="y"
                    stroke="var(--color-lime)"
                    strokeWidth={2.5}
                    dot={chart.length < 3}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>
                {chartTitle} – {sel?.nazwa}, tygodniowe maksimum
              </caption>
              <thead>
                <tr>
                  <th>Tydzień od</th>
                  <th>Wartość</th>
                </tr>
              </thead>
              <tbody>
                {chart.map((p) => (
                  <tr key={p.x}>
                    <td>{formatDayMonthLong(p.x, tz)}</td>
                    <td>{valueText(p.y, typ)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-4 lg:gap-5 items-start">
        <Card className="p-5 lg:p-6 min-w-0">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="text-[18px] font-bold">Rekordy osobiste</h2>
            <Link href="/historia" className="text-lime text-[14px] hover:underline">
              Historia →
            </Link>
          </div>
          {d.rekordy.length === 0 ? (
            <p className="text-muted text-[14px] py-4">
              Brak rekordów – pojawią się po pierwszych ukończonych seriach.
            </p>
          ) : (
            <div className="overflow-x-auto -mx-2">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-muted text-[11px] uppercase tracking-wide border-b border-line">
                    <th scope="col" className="font-semibold px-2 py-2.5">
                      Ćwiczenie
                    </th>
                    <th scope="col" className="font-semibold px-2 py-2.5">
                      1 powt.
                    </th>
                    <th scope="col" className="font-semibold px-2 py-2.5">
                      Najlepsza seria
                    </th>
                    <th scope="col" className="font-semibold px-2 py-2.5">
                      Data
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.rekordy.map((r) => {
                    const recent1 = r.jeden_rm !== null && r.data >= recentCut;
                    const recentBest = r.najlepsza !== null && r.najlepsza.data >= recentCut;
                    return (
                      <tr key={r.cwiczenie.id} className="[&>td]:px-2 [&>td]:py-3">
                        <td className="font-semibold">
                          <button
                            type="button"
                            className="text-left hover:underline"
                            onClick={() => onExercise(r.cwiczenie.id)}
                          >
                            {r.cwiczenie.nazwa}
                          </button>
                        </td>
                        <td className={cx("num text-[17px] whitespace-nowrap", recent1 && "text-orange")}>
                          {r.jeden_rm !== null ? formatLoad(r.jeden_rm, r.cwiczenie.tryb_obciazenia) : "—"}
                        </td>
                        <td className={cx("whitespace-nowrap", recentBest ? "text-orange" : "text-ink")}>
                          {setText(r.najlepsza, r.cwiczenie.typ_pomiaru, r.cwiczenie.tryb_obciazenia)}
                        </td>
                        <td className="text-muted whitespace-nowrap">
                          {formatDayMonth(r.najlepsza?.data ?? r.data, tz)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-faint text-[12px] mt-3">
            „1 powt.” to rzeczywiście wykonana seria z 1 powtórzeniem. Na pomarańczowo rekordy z ostatnich 30
            dni.
          </p>
        </Card>

        <Card className="p-5 lg:p-6 min-w-0">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-[18px] font-bold">Serie na partię · {range.label}</h2>
            <span className="text-muted text-[13px]">{totalGroup} serii</span>
          </div>
          {d.serie_na_partie.length === 0 ? (
            <p className="text-muted text-[14px] py-4">Brak serii roboczych w tym okresie.</p>
          ) : (
            <ul className="space-y-2.5">
              {d.serie_na_partie.map((g) => (
                <li key={g.nazwa} className="grid grid-cols-[90px_1fr_36px] items-center gap-3">
                  <span className="text-[14px] truncate">{g.nazwa}</span>
                  <span className="h-3 rounded-full bg-raised overflow-hidden" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-lime"
                      style={{ width: `${(g.serie / maxGroup) * 100}%` }}
                    />
                  </span>
                  <span className="num text-[17px] text-right">
                    {g.serie}
                    <span className="sr-only"> serii</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-faint text-[12px] mt-3">
            Liczone serie robocze, przypisane do dominującej partii ćwiczenia.
          </p>
        </Card>
      </div>

      <BodyMass d={d} onAdd={onAdd} />
    </div>
  );
}

function BodyMass({ d, onAdd }: { d: Progress; onAdd: () => void }) {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const last = d.ostatni_pomiar;
  const pts = d.pomiary.map((p) => ({ x: p.data_pomiaru, y: p.masa_kg }));
  return (
    <Card className="p-5 lg:p-6">
      <div className="grid md:grid-cols-[minmax(0,240px)_1fr_auto] gap-4 md:gap-8 items-center">
        <div>
          <p className="text-muted text-[13px]">Masa ciała</p>
          <p className="num text-[40px] leading-[1.05] mt-1">{last ? formatKg(last.masa_kg, 1) : "—"}</p>
          <p className="text-muted text-[13px] mt-1">
            {last
              ? `${d.zmiana_masy !== null ? `${d.zmiana_masy > 0 ? "+" : d.zmiana_masy < 0 ? "−" : "±"}${formatKg(Math.abs(d.zmiana_masy), 1)} w okresie · ` : ""}ostatni pomiar ${formatDayMonth(last.data_pomiaru + "T12:00:00Z", tz)}`
              : "Nie masz jeszcze pomiarów. Dodaj pierwszy, aby śledzić zmiany."}
          </p>
        </div>
        <div className={cx("h-[64px] min-w-0", pts.length < 2 && "hidden md:block")} aria-hidden="true">
          {pts.length >= 2 && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pts} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                <YAxis hide domain={["dataMin - 0.5", "dataMax + 0.5"]} />
                <Line
                  type="linear"
                  dataKey="y"
                  stroke="var(--color-blue)"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        <Button variant="secondary" icon="plus" onClick={onAdd}>
          {last ? "Dodaj pomiar" : "Dodaj pierwszy pomiar"}
        </Button>
      </div>
    </Card>
  );
}
