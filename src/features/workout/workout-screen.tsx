"use client";

import { useEffect, useMemo, useState } from "react";
import { useUser } from "@/components/providers/session";
import { Banner, Button, Chip, Icon, IconButton, Modal, useToast } from "@/components/ui";
import { ExercisePicker } from "@/features/exercises/picker";
import { formatMmSs } from "@/lib/format";
import { workoutVolume, type TypPomiaru } from "@/lib/metrics";
import type { LocalWorkout, SeriaDB } from "@/lib/offline/db";
import type { OfflinePackage } from "@/lib/types";
import { doneError, exProgress, exTarget, lastSummary, type SetRow } from "./exercise-utils";
import { ExerciseMenu, SetOptionsSheet } from "./dialogs";
import { FinishDialog } from "./finish-dialog";
import { WorkoutHeader } from "./header";
import { ExerciseList, NoteField } from "./parts";
import { RestCard, RestPill } from "./rest";
import { SetList, SetTable, type SetActions } from "./sets";
import { useNow, useRest, useWakeLock } from "./hooks";
import {
  addExercise,
  addSet,
  freeExercise,
  freshSet,
  moveExercise,
  removeExercise,
  removeSet,
  setExerciseNote,
  updateSet,
  updateWorkoutMeta,
} from "./store";

export function WorkoutScreen({
  db,
  w,
  pkg,
  pending,
  top,
}: {
  db: SeriaDB;
  w: LocalWorkout;
  pkg: OfflinePackage | null;
  pending: number;
  top?: React.ReactNode;
}) {
  const user = useUser();
  const toast = useToast();
  const now = useNow(1000);
  const rest = useRest(db);
  useWakeLock(true);
  const [current, setCurrent] = useState<string | null>(
    () => (w.cwiczenia.find((e) => !exProgress(e).all) ?? w.cwiczenia[0])?.id ?? null,
  );
  const [picker, setPicker] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [techOpen, setTechOpen] = useState(false);
  const [setSheet, setSetSheet] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);

  const idx = Math.max(
    0,
    w.cwiczenia.findIndex((e) => e.id === current),
  );
  const ex = w.cwiczenia[idx] ?? null;
  useEffect(() => {
    if (!ex && w.cwiczenia.length) setCurrent(w.cwiczenia[0].id);
  }, [ex, w.cwiczenia]);

  const stats = useMemo(() => {
    const exs = w.cwiczenia.map((c) => ({
      typ_pomiaru: c.migawka.typ_pomiaru as TypPomiaru,
      serie: c.serie,
    }));
    const total = w.cwiczenia.reduce((a, c) => a + c.serie.filter((s) => s.typ === "robocza").length, 0);
    const done = w.cwiczenia.reduce(
      (a, c) => a + c.serie.filter((s) => s.typ === "robocza" && s.wykonano).length,
      0,
    );
    return { volume: workoutVolume(exs), total, done };
  }, [w]);
  const elapsed = now - new Date(w.rozpoczeto).getTime();
  const pkgEx = (id: string) => pkg?.cwiczenia.find((c) => c.id === id);
  const last = ex ? pkg?.ostatnie_wyniki[ex.cwiczenie_id] : undefined;
  const next = w.cwiczenia[idx + 1] ?? null;

  const run = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nie udało się zapisać zmiany", "error");
    }
  };

  const toggleDone = async (stale: SetRow) => {
    if (!ex) return;
    // wartości wpisane tuż przed stuknięciem „OK” zapisują się przy utracie fokusu – czytamy stan po zapisie
    const s = (await freshSet(db, w.id, stale.id)) ?? stale;
    if (s.wykonano) return run(updateSet(db, w.id, s.id, { wykonano: null }));
    const err = doneError(ex, s);
    if (err) {
      setInvalid(s.id);
      toast(err, "error");
      return;
    }
    setInvalid(null);
    await run(updateSet(db, w.id, s.id, { wykonano: new Date().toISOString() }));
    const remaining = w.cwiczenia.some((c) => c.serie.some((x) => !x.wykonano && x.id !== s.id));
    if (remaining) {
      const secs =
        s.typ === "rozgrzewkowa"
          ? Math.min(60, ex.migawka.cel_przerwa_s ?? user.przerwa_domyslna_s)
          : (ex.migawka.cel_przerwa_s ?? user.przerwa_domyslna_s);
      void rest.start(secs, ex.id);
    }
  };

  const setActions: SetActions = {
    change: (setId, patch) => void run(updateSet(db, w.id, setId, patch)),
    toggle: (set) => void toggleDone(set),
    remove: (setId) => void run(removeSet(db, w.id, setId)),
    openOptions: setSetSheet,
  };

  const goNext = () => {
    if (next) setCurrent(next.id);
    else setFinishOpen(true);
  };

  const addFromPicker = async (id: string) => {
    const p = pkgEx(id);
    if (!p) return;
    try {
      const newId = await addExercise(db, w.id, freeExercise(p, pkg?.ostatnie_wyniki[id]));
      setCurrent(newId);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nie udało się dodać ćwiczenia", "error");
    }
  };

  const typ = ex?.migawka.typ_pomiaru;
  const tryb = ex?.migawka.tryb_obciazenia ?? "calkowity";
  const technique = ex ? (pkgEx(ex.cwiczenie_id)?.technika ?? []) : [];
  const allDone = ex ? exProgress(ex).all : false;
  const sheetSet = ex?.serie.find((s) => s.id === setSheet) ?? null;

  return (
    <div className="lg:static fixed inset-0 z-40 lg:z-auto bg-bg lg:bg-transparent overflow-y-auto lg:overflow-visible">
      <WorkoutHeader
        w={w}
        currentIndex={idx}
        elapsedMs={elapsed}
        stats={stats}
        onFinish={() => setFinishOpen(true)}
        onOpenList={() => setListOpen(true)}
        onSelect={setCurrent}
      />
      {pending > 0 && (
        <p className="sr-only" role="status">
          {pending} zmian czeka na synchronizację
        </p>
      )}
      <div className="lg:grid lg:grid-cols-[300px_1fr] lg:gap-6 items-start px-4 lg:px-0 pb-[120px] lg:pb-0">
        {/* Lista ćwiczeń (desktop) */}
        <nav aria-label="Ćwiczenia treningu" className="hidden lg:block card p-2.5">
          <ExerciseList w={w} current={ex?.id ?? null} onSelect={setCurrent} />
          <button
            type="button"
            onClick={() => setPicker(true)}
            className="mt-1 w-full h-12 rounded-[12px] border border-dashed border-line-strong bg-raised/40 font-semibold inline-flex items-center justify-center gap-2 hover:bg-raised"
          >
            <Icon name="plus" size={18} /> Dodaj ćwiczenie
          </button>
        </nav>

        <div className="flex flex-col gap-4 lg:gap-5 pt-4 lg:pt-0 min-w-0">
          {top}
          <RestCard rest={rest} />
          {!ex ? (
            <div className="card p-6 text-center">
              <p className="font-semibold">Trening nie ma jeszcze ćwiczeń</p>
              <Button className="mt-4" icon="plus" onClick={() => setPicker(true)}>
                Dodaj ćwiczenie
              </Button>
            </div>
          ) : (
            <section className="lg:card lg:p-6" aria-labelledby="cw-nazwa">
              <p className="lg:hidden text-muted text-[14px] mb-1">
                Ćwiczenie {idx + 1} z {w.cwiczenia.length}
              </p>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 id="cw-nazwa" className="h-display text-[30px] lg:text-[34px] min-w-0 break-words">
                  {ex.migawka.nazwa_cwiczenia}
                </h2>
                <div className="hidden lg:flex items-center gap-2">
                  {lastSummary(last, typ!, tryb) && <Chip>Ostatnio: {lastSummary(last, typ!, tryb)}</Chip>}
                  {technique.length > 0 && (
                    <button type="button" onClick={() => setTechOpen(true)}>
                      <Chip tone="olive">Technika</Chip>
                    </button>
                  )}
                  <IconButton icon="more" label="Opcje ćwiczenia" onClick={() => setMenuOpen(true)} />
                </div>
              </div>
              <p className="hidden lg:block text-muted text-[14px] mt-1">
                Cel: {exTarget(ex)}
                {ex.migawka.cel_przerwa_s ? ` · przerwa ${formatMmSs(ex.migawka.cel_przerwa_s)}` : ""}
                {ex.migawka.podstawa_ciezaru ? ` · ${ex.migawka.podstawa_ciezaru}` : ""}
              </p>
              <div className="lg:hidden flex flex-wrap gap-2 mt-2">
                <Chip>Cel {exTarget(ex)}</Chip>
                {lastSummary(last, typ!, tryb) && <Chip>Ostatnio {lastSummary(last, typ!, tryb)}</Chip>}
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Opcje ćwiczenia"
                  className="h-7 px-2 rounded-full bg-chip text-muted inline-flex items-center"
                >
                  <Icon name="more" size={18} />
                </button>
              </div>
              {ex.migawka.cel_procent_1rm !== null && ex.migawka.cel_ciezar_kg === null && (
                <div className="mt-3">
                  <Banner tone="orange" icon="info">
                    Cel to {String(ex.migawka.cel_procent_1rm).replace(".", ",")}% 1RM, ale nie masz jeszcze
                    rekordu w tym ćwiczeniu. Wpisz ciężar ręcznie – po treningu policzymy e1RM.
                  </Banner>
                </div>
              )}

              <SetTable ex={ex} last={last} invalid={invalid} actions={setActions} />

              {/* Serie – telefon */}
              <div className="lg:hidden mt-4">
                <SetList ex={ex} last={last} invalid={invalid} actions={setActions} />
                <button
                  type="button"
                  onClick={() => run(addSet(db, w.id, ex.id, "robocza"))}
                  disabled={ex.serie.length >= 30}
                  className="mt-2.5 w-full h-14 rounded-[16px] border border-dashed border-line-strong font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Icon name="plus" size={18} /> Dodaj serię
                </button>
                {next && (
                  <button
                    type="button"
                    onClick={() => setCurrent(next.id)}
                    className="mt-4 w-full text-left card px-5 py-4"
                  >
                    <span className="block text-muted text-[13px]">Dalej</span>
                    <span className="block font-semibold text-[17px] mt-0.5">
                      {next.migawka.nazwa_cwiczenia}
                    </span>
                    <span className="block text-muted text-[14px] mt-0.5">{exTarget(next)}</span>
                  </button>
                )}
              </div>

              <div className="hidden lg:flex flex-wrap gap-2.5 mt-4">
                <Button
                  variant="secondary"
                  icon="plus"
                  disabled={ex.serie.length >= 30}
                  onClick={() => run(addSet(db, w.id, ex.id, "robocza"))}
                >
                  Dodaj serię
                </Button>
                <Button
                  variant="secondary"
                  disabled={ex.serie.length >= 30}
                  onClick={() => run(addSet(db, w.id, ex.id, "rozgrzewkowa"))}
                >
                  Seria rozgrzewkowa
                </Button>
              </div>
              <div className="hidden lg:block mt-5">
                <NoteField
                  key={ex.id}
                  label="Notatka do ćwiczenia"
                  value={ex.notatka ?? ""}
                  placeholder="np. lekki ból lędźwi przy 3. serii"
                  onSave={(v) => run(setExerciseNote(db, w.id, ex.id, v))}
                />
              </div>
              <div className="hidden lg:flex justify-end mt-5">
                <Button variant={allDone ? "primary" : "secondary"} iconRight="arrow-right" onClick={goNext}>
                  {next ? "Następne ćwiczenie" : "Zakończ trening"}
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Dolny pasek – telefon */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-bg/95 backdrop-blur border-t border-line px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] flex gap-3">
        <RestPill rest={rest} />
        <Button size="lg" className="flex-1" iconRight="arrow-right" onClick={goNext}>
          {next ? "Następne" : "Zakończ"}
        </Button>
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
        exclude={w.cwiczenia.map((c) => c.cwiczenie_id)}
        onPick={addFromPicker}
      />

      {ex && (
        <ExerciseMenu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          ex={ex}
          isFirst={idx === 0}
          isLast={idx === w.cwiczenia.length - 1}
          hasTechnique={technique.length > 0}
          onShowList={() => setListOpen(true)}
          onShowTechnique={() => setTechOpen(true)}
          onAddWarmup={() => void run(addSet(db, w.id, ex.id, "rozgrzewkowa"))}
          onMove={(dir) => void run(moveExercise(db, w.id, ex.id, dir))}
          onAddExercise={() => setPicker(true)}
          onRemove={() => void run(removeExercise(db, w.id, ex.id))}
          onSaveNote={(note) => void run(setExerciseNote(db, w.id, ex.id, note))}
        />
      )}
      <Modal open={listOpen} onClose={() => setListOpen(false)} title="Ćwiczenia treningu" sheet>
        <ExerciseList
          w={w}
          current={ex?.id ?? null}
          onSelect={(id) => {
            setCurrent(id);
            setListOpen(false);
          }}
        />
        <Button
          variant="secondary"
          block
          icon="plus"
          className="mt-3"
          onClick={() => (setListOpen(false), setPicker(true))}
        >
          Dodaj ćwiczenie
        </Button>
        <div className="mt-5">
          <NoteField
            label="Notatka do treningu"
            value={w.notatki ?? ""}
            placeholder="Jak poszło?"
            onSave={(v) => run(updateWorkoutMeta(db, w.id, { notatki: v || null }))}
          />
        </div>
      </Modal>

      <Modal
        open={techOpen}
        onClose={() => setTechOpen(false)}
        title={`Technika: ${ex?.migawka.nazwa_cwiczenia ?? ""}`}
      >
        <ol className="space-y-2.5 list-decimal pl-5 text-[15px]">
          {technique.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ol>
      </Modal>

      {sheetSet && (
        <SetOptionsSheet
          set={sheetSet}
          onClose={() => setSetSheet(null)}
          onChangeRpe={(rpe) => void run(updateSet(db, w.id, sheetSet.id, { rpe }))}
          onToggleType={() =>
            void run(
              updateSet(db, w.id, sheetSet.id, {
                typ: sheetSet.typ === "robocza" ? "rozgrzewkowa" : "robocza",
              }),
            )
          }
          onRemove={() => void run(removeSet(db, w.id, sheetSet.id))}
        />
      )}
      <FinishDialog open={finishOpen} onClose={() => setFinishOpen(false)} db={db} w={w} stats={stats} />
    </div>
  );
}
