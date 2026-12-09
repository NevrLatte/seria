"use client";

import { useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  Icon,
  Input,
  cx,
  useToast,
} from "@/components/ui";
import { ExercisePicker } from "@/features/exercises/picker";
import { formatDayMonth, formatFullDateTime, plural } from "@/lib/format";
import type { SeriaDB } from "@/lib/offline/db";
import { targetText } from "@/lib/target";
import type { OfflinePackage } from "@/lib/types";
import { useShelvedWorkouts } from "./hooks";
import { discardLocalWorkout, freeExercise, resumeShelved, startWorkout, type NewExercise } from "./store";

export function StartScreen({
  db,
  pkg,
  preselect,
}: {
  db: SeriaDB;
  pkg: OfflinePackage | null;
  preselect: string | null;
}) {
  const toast = useToast();
  const r = pkg?.realizacja ?? null;
  const [picked, setDayId] = useState<string | null>(null);
  const dayId =
    picked ??
    (preselect && r?.dni.some((d) => d.id === preselect)
      ? preselect
      : (r?.nastepny_dzien_id ?? r?.dni[0]?.id ?? null));
  const [busy, setBusy] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [freeList, setFreeList] = useState<string[]>([]);
  const [freeTitle, setFreeTitle] = useState("Trening dowolny");
  const [picker, setPicker] = useState(false);
  const shelved = useShelvedWorkouts(db);
  const day = r?.dni.find((d) => d.id === dayId) ?? null;

  const begin = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      await fn();
      // bez nawigacji Next (offline nie da się pobrać RSC – skończyłoby się przeładowaniem strony); ekran treningu pojawi się sam
      if (location.search) window.history.replaceState(null, "", "/trening");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nie udało się rozpocząć treningu", "error");
    } finally {
      setBusy(false);
    }
  };

  const startPlan = () =>
    begin(() => {
      if (!r || !day) throw new Error("Wybierz dzień planu");
      const ex: NewExercise[] = day.cwiczenia.map((c) => ({
        cwiczenie_id: c.cwiczenie_id,
        cwiczenie_planu_id: c.cwiczenie_planu_id,
        nazwa: c.nazwa,
        slug: c.slug,
        typ_pomiaru: c.typ_pomiaru,
        tryb_obciazenia: c.tryb_obciazenia,
        jednostronne: c.jednostronne,
        cel: {
          serie: c.cel.serie,
          powtorzenia: c.cel.powtorzenia,
          czas_s: c.cel.czas_s,
          ciezar_kg: c.cel.ciezar_kg,
          procent_1rm: c.cel.procent_1rm,
          przerwa_s: c.cel.przerwa_s,
          podstawa: c.cel.podstawa,
        },
      }));
      return startWorkout(db, {
        tytul: day.nazwa,
        nazwa_planu: r.plan_nazwa,
        realizacja_id: r.id,
        dzien_planu_id: day.id,
        tydzien: r.biezacy_tydzien,
        cwiczenia: ex,
      });
    });

  const startFree = () =>
    begin(() => {
      const ex = freeList.map((id) => {
        const p = pkg!.cwiczenia.find((c) => c.id === id)!;
        return freeExercise(p, pkg!.ostatnie_wyniki[id]);
      });
      return startWorkout(db, {
        tytul: freeTitle.trim() || "Trening dowolny",
        realizacja_id: null,
        dzien_planu_id: null,
        cwiczenia: ex,
      });
    });

  return (
    <>
      <AppHeader
        title="Trening"
        sub={
          r
            ? `${r.plan_nazwa} · tydzień ${r.biezacy_tydzien} z ${r.liczba_tygodni}`
            : "Rozpocznij trening wg planu albo dobierz ćwiczenia na bieżąco."
        }
      />

      {shelved.length > 0 && (
        <div className="mb-5 space-y-3">
          {shelved.map((s) => (
            <Banner
              key={s.id}
              tone="orange"
              icon="archive"
              action={
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => resumeShelved(db, s.id)}>
                    Wyślij
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (
                        confirm("Usunąć odłożony trening z tego urządzenia? Tej operacji nie można cofnąć.")
                      )
                        void discardLocalWorkout(db, s.id);
                    }}
                  >
                    Usuń
                  </Button>
                </div>
              }
            >
              Odłożony trening „{s.tytul}” z {formatFullDateTime(s.rozpoczeto)} czeka na urządzeniu. Wyślij
              go, gdy na koncie nie będzie innego treningu w toku.
            </Banner>
          ))}
        </div>
      )}

      {!pkg && (
        <div className="mb-5">
          <Banner tone="orange" icon="wifi-off">
            Brak danych planu na tym urządzeniu. Połącz się z internetem, aby pobrać plan i bazę ćwiczeń do
            pracy offline.
          </Banner>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {r ? (
          <Card className="p-5 lg:p-6 min-w-0">
            <h2 className="text-[18px] font-bold mb-3">Wybierz dzień</h2>
            <div className="flex gap-2 scroll-x pb-1" role="radiogroup" aria-label="Dzień planu">
              {r.dni.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={d.id === dayId}
                  onClick={() => setDayId(d.id)}
                  className={cx(
                    "shrink-0 rounded-[12px] border px-4 py-2.5 text-left min-w-[140px]",
                    d.id === dayId
                      ? "border-lime bg-lime-soft/70"
                      : "border-line bg-raised hover:border-line-strong",
                  )}
                >
                  <span className="block font-semibold text-[15px]">{d.nazwa}</span>
                  <span className={cx("block text-[12px] mt-0.5", d.wykonany ? "text-lime" : "text-muted")}>
                    {d.wykonany
                      ? "✓ zrobiony w tym tygodniu"
                      : d.id === r.nastepny_dzien_id
                        ? "następny"
                        : "do zrobienia"}
                  </span>
                </button>
              ))}
            </div>
            {day && (
              <>
                {day.wykonany && (
                  <div className="mt-4">
                    <Banner tone="neutral" icon="info">
                      Ten dzień jest już zaliczony w tym tygodniu. Możesz go powtórzyć – trening trafi do
                      historii, ale nie zaliczy dnia ponownie.
                    </Banner>
                  </div>
                )}
                <ul className="mt-4 divide-y divide-line">
                  {day.cwiczenia.map((c) => (
                    <li key={c.cwiczenie_planu_id} className="py-3.5 flex items-center justify-between gap-4">
                      <span className="min-w-0">
                        <span className="block font-medium truncate">{c.nazwa}</span>
                        {c.cel.podstawa && (
                          <span className="block text-muted text-[12px]">{c.cel.podstawa}</span>
                        )}
                        {c.cel.wymaga_referencji && (
                          <span className="block text-orange text-[12px]">
                            Brak 1RM – ciężar wpiszesz ręcznie
                          </span>
                        )}
                      </span>
                      <span className="text-muted text-[14px] whitespace-nowrap">
                        {targetText(c.cel, c.typ_pomiaru, c.tryb_obciazenia)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3 mt-5">
                  <Button size="lg" icon="play" loading={busy} onClick={startPlan}>
                    Rozpocznij: {day.nazwa}
                  </Button>
                  <Chip>ok. {day.szacowany_czas_min} min</Chip>
                </div>
              </>
            )}
          </Card>
        ) : (
          <Card className="p-6">
            <EmptyState
              icon="layout"
              title="Brak aktywnego planu"
              action={
                <ButtonLink href="/gotowe-plany" variant="secondary">
                  Przeglądaj gotowe plany
                </ButtonLink>
              }
            >
              Aktywuj plan, a pokażemy tu dni treningowe z celami na bieżący tydzień. Możesz też od razu
              zacząć trening dowolny.
            </EmptyState>
          </Card>
        )}

        <Card className="p-5 lg:p-6">
          <h2 className="text-[18px] font-bold">Trening dowolny</h2>
          <p className="text-muted text-[14px] mt-1">
            Dobierz ćwiczenia – wartości startowe weźmiemy z ostatniego treningu.
          </p>
          {!freeOpen ? (
            <Button
              variant="secondary"
              block
              className="mt-4"
              icon="plus"
              disabled={!pkg}
              onClick={() => setFreeOpen(true)}
            >
              Zbuduj trening
            </Button>
          ) : (
            <div className="mt-4 space-y-3">
              <Input
                label="Nazwa treningu"
                value={freeTitle}
                maxLength={80}
                onChange={(e) => setFreeTitle(e.target.value)}
              />
              <ul className="space-y-2">
                {freeList.map((id, i) => {
                  const c = pkg?.cwiczenia.find((x) => x.id === id);
                  const last = pkg?.ostatnie_wyniki[id];
                  return (
                    <li key={id} className="flex items-center gap-3 rounded-[12px] bg-raised px-3 py-2.5">
                      <span className="text-muted text-[13px] w-5">{i + 1}.</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium truncate">{c?.nazwa}</span>
                        <span className="block text-muted text-[12px]">
                          {last
                            ? `ostatnio ${formatDayMonth(last.data)} · ${last.serie.length} ${plural(last.serie.length, "seria", "serie", "serii")}`
                            : "pierwszy raz"}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Usuń ${c?.nazwa}`}
                        className="text-muted hover:text-ink p-1"
                        onClick={() => setFreeList((l) => l.filter((x) => x !== id))}
                      >
                        <Icon name="x" size={18} />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Button variant="outline" block icon="plus" onClick={() => setPicker(true)}>
                Dodaj ćwiczenie
              </Button>
              <Button block size="lg" icon="play" loading={busy} onClick={startFree}>
                {freeList.length ? "Start" : "Start bez ćwiczeń"}
              </Button>
            </div>
          )}
        </Card>
      </div>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        items={(pkg?.cwiczenia ?? []).map((c) => ({
          id: c.id,
          nazwa: c.nazwa,
          grupa: c.grupa,
          sprzet: c.sprzet,
          status: c.status,
        }))}
        exclude={freeList}
        onPick={(id) => setFreeList((l) => (l.includes(id) ? l : [...l, id]))}
      />
    </>
  );
}
