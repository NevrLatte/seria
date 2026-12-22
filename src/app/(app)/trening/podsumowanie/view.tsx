"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  StatCard,
  useToast,
} from "@/components/ui";
import { useLocalDb } from "@/features/workout/hooks";
import { api, errorMessage } from "@/lib/api";
import {
  formatDurationMin,
  formatFullDateTime,
  formatLoad,
  formatSeconds,
  formatTons,
  formatVolume,
  plural,
} from "@/lib/format";
import { workoutVolume, type TypPomiaru } from "@/lib/metrics";
import type { FinishSummary, WorkoutDTO } from "@/lib/types";

const REC_LABEL: Record<string, string> = {
  jeden_rm: "1RM",
  e1rm: "e1RM",
  max_powtorzen: "maks. powtórzeń",
  max_czas: "maks. czas",
};

export function SummaryView() {
  const id = useSearchParams().get("id") ?? "";
  const user = useUser();
  const db = useLocalDb();
  const qc = useQueryClient();
  const toast = useToast();
  const local = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [db, id]);
  const pendingCount =
    useLiveQuery(() => (id ? db.outbox.where("workout_id").equals(id).count() : 0), [db, id]) ?? 0;
  const synced = pendingCount === 0;
  const remote = useQuery({
    queryKey: ["summary", id],
    enabled: !!id && synced,
    queryFn: async () => {
      const [s, w] = await Promise.all([
        api.get<{ podsumowanie: FinishSummary }>(`/api/workouts/${id}/summary`),
        api.get<{ trening: WorkoutDTO }>(`/api/workouts/${id}`),
      ]);
      return { podsumowanie: s.podsumowanie, trening: w.trening };
    },
  });
  const [rejected, setRejected] = useState<string[]>([]);

  const w: WorkoutDTO | undefined = remote.data?.trening ?? local ?? undefined;
  const sum: FinishSummary | null | undefined = local?.podsumowanie ?? remote.data?.podsumowanie;
  if (!id) return <EmptyState title="Brak treningu do podsumowania" />;
  if (!w) {
    if (remote.isError) return <ErrorState error={remote.error} onRetry={() => remote.refetch()} />;
    return <LoadingBlock rows={3} />;
  }
  const exs = w.cwiczenia.map((c) => ({ typ_pomiaru: c.migawka.typ_pomiaru as TypPomiaru, serie: c.serie }));
  const volume = sum?.objetosc ?? workoutVolume(exs);
  const sets = sum?.serie ?? w.cwiczenia.reduce((a, c) => a + c.serie.filter((s) => s.wykonano).length, 0);
  const duration =
    sum?.czas_ms ?? (w.zakonczono ? new Date(w.zakonczono).getTime() - new Date(w.rozpoczeto).getTime() : 0);
  const abandoned = w.status === "przerwany";

  const reject = async (cp: string) => {
    try {
      await api.post("/api/realizations/progression-reject", { trening_id: id, cwiczenie_planu_id: cp });
      setRejected((r) => [...r, cp]);
      toast("Zostawiamy dotychczasowy ciężar", "info");
      void qc.invalidateQueries();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <>
      <AppHeader
        eyebrow={formatFullDateTime(w.rozpoczeto, user.strefa_czasowa)}
        title={abandoned ? "Trening przerwany" : "Dobra robota!"}
        sub={w.tytul + (w.nazwa_planu ? ` · ${w.nazwa_planu}` : "")}
      />
      {!synced && (
        <div className="mb-5">
          <Banner tone="orange" icon="cloud">
            Trening jest zapisany na tym urządzeniu i czeka na synchronizację ({pendingCount}{" "}
            {plural(pendingCount, "zmiana", "zmiany", "zmian")}). Rekordy i progresję policzymy po wysłaniu.
          </Banner>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 mb-6">
        <StatCard label="Czas" value={formatDurationMin(duration)} />
        <StatCard label="Objętość" value={formatTons(volume)} sub="kg × powtórzenia" />
        <StatCard label="Serie" value={sets} sub={sum ? `${sum.serie_robocze} roboczych` : undefined} />
        <StatCard
          label="Nowe rekordy"
          value={sum ? new Set(sum.nowe_rekordy.map((r) => r.seria_id)).size : "…"}
          tone="orange"
        />
      </div>

      {sum && (sum.plan_ukonczony || sum.nowy_tydzien || sum.zaliczono_dzien) && (
        <div className="mb-5">
          <Banner tone="lime" icon="check">
            {sum.plan_ukonczony
              ? "Plan ukończony – gratulacje! Wybierz kolejny plan w zakładce Moje plany."
              : sum.nowy_tydzien
                ? `Tydzień zaliczony – zaczynasz tydzień ${sum.nowy_tydzien}.`
                : "Dzień planu zaliczony."}
          </Banner>
        </div>
      )}

      <div
        className={
          sum && (sum.nowe_rekordy.length || sum.progresja.length)
            ? "grid lg:grid-cols-2 gap-5 items-start"
            : "grid gap-5 max-w-[720px]"
        }
      >
        <div
          className={
            sum && (sum.nowe_rekordy.length || sum.progresja.length) ? "flex flex-col gap-5" : "hidden"
          }
        >
          {sum && sum.nowe_rekordy.length > 0 && (
            <Card className="p-5 lg:p-6">
              <h2 className="text-[18px] font-bold mb-3">Nowe rekordy</h2>
              <ul className="flex flex-col gap-2.5">
                {sum.nowe_rekordy.map((r) => (
                  <li
                    key={r.seria_id + r.typ}
                    className="rounded-[12px] bg-raised px-4 py-3 flex items-center justify-between gap-4"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold truncate">{r.cwiczenie}</span>
                      <span className="block text-muted text-[13px]">{REC_LABEL[r.typ] ?? r.typ}</span>
                    </span>
                    <span className="num text-[24px] text-orange whitespace-nowrap">
                      {r.typ === "max_czas"
                        ? formatSeconds(r.wartosc)
                        : r.typ === "max_powtorzen"
                          ? `${r.wartosc} powt.`
                          : formatLoad(r.wartosc, "calkowity")}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {sum && sum.progresja.length > 0 && (
            <Card className="p-5 lg:p-6">
              <h2 className="text-[18px] font-bold">Progresja na kolejny trening</h2>
              <p className="text-muted text-[14px] mt-1 mb-3">
                Wszystkie serie robocze wykonane zgodnie z celem – podnosimy ciężar. Możesz odrzucić podwyżkę.
              </p>
              <ul className="divide-y divide-line">
                {sum.progresja.map((p) => (
                  <li key={p.cwiczenie_planu_id} className="py-3 flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium truncate">{p.cwiczenie}</span>
                      <span className="block text-[14px]">
                        <span className="text-muted">{formatLoad(p.z, "calkowity")} → </span>
                        <span className="text-lime font-semibold">{formatLoad(p.na, "calkowity")}</span>
                      </span>
                    </span>
                    {rejected.includes(p.cwiczenie_planu_id) ? (
                      <span className="text-muted text-[13px]">odrzucono</span>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => reject(p.cwiczenie_planu_id)}>
                        Zostaw {formatLoad(p.z, "calkowity")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <Card className="p-5 lg:p-6">
          <h2 className="text-[18px] font-bold mb-2">Wykonane serie</h2>
          <ul className="divide-y divide-line">
            {w.cwiczenia.map((c) => {
              const done = c.serie.filter((s) => s.wykonano);
              if (!done.length) return null;
              return (
                <li key={c.id} className="py-3">
                  <p className="font-semibold">{c.migawka.nazwa_cwiczenia}</p>
                  <p className="text-muted text-[14px] mt-0.5">
                    {done
                      .map((s) =>
                        c.migawka.typ_pomiaru === "czas"
                          ? formatSeconds(s.czas_s)
                          : c.migawka.typ_pomiaru === "powtorzenia"
                            ? `${s.powtorzenia}`
                            : `${formatLoad(s.ciezar_kg, c.migawka.tryb_obciazenia)} × ${s.powtorzenia}${s.typ === "rozgrzewkowa" ? " (R)" : ""}`,
                      )
                      .join(", ")}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="text-muted text-[13px] mt-3">Objętość: {formatVolume(volume)}</p>
        </Card>
      </div>
      <div className="flex flex-wrap gap-2.5 mt-6">
        <ButtonLink href="/pulpit">Wróć na pulpit</ButtonLink>
        {synced && (
          <ButtonLink href={`/historia/${id}`} variant="secondary">
            Zobacz w historii
          </ButtonLink>
        )}
      </div>
    </>
  );
}
