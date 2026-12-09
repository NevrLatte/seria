"use client";

/** Nagłówek trwającego treningu: pasek z metrykami (desktop) i przypięty nagłówek z postępem ćwiczeń (telefon). */
import { useRouter } from "next/navigation";
import { Button, IconButton, cx } from "@/components/ui";
import { formatClock, formatVolume } from "@/lib/format";
import type { LocalWorkout } from "@/lib/offline/db";
import { exProgress } from "./exercise-utils";
import { Metric } from "./parts";

export interface WorkoutStats {
  volume: number;
  total: number;
  done: number;
}

interface Props {
  w: LocalWorkout;
  currentIndex: number;
  elapsedMs: number;
  stats: WorkoutStats;
  onFinish: () => void;
  onOpenList: () => void;
  onSelect: (exerciseId: string) => void;
}

export function WorkoutHeader({ w, currentIndex, elapsedMs, stats, onFinish, onOpenList, onSelect }: Props) {
  const router = useRouter();
  return (
    <>
      <section className="hidden lg:flex card px-6 py-5 items-center gap-8 mb-6" aria-label="Trening w toku">
        <div className="min-w-0 flex-1">
          <p className="text-muted text-[13px] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red animate-pulse" aria-hidden />
            Trening w toku{w.nazwa_planu ? ` · ${w.nazwa_planu}` : ""}
          </p>
          <h1 className="text-[22px] font-bold truncate">{w.tytul}</h1>
        </div>
        <Metric label="Czas" value={formatClock(elapsedMs)} />
        <Metric label="Objętość" value={formatVolume(stats.volume)} />
        <Metric label="Serie" value={`${stats.done} / ${stats.total}`} />
        <Button onClick={onFinish}>Zakończ trening</Button>
      </section>

      <div className="lg:hidden sticky top-0 z-20 bg-bg/95 backdrop-blur border-b border-line safe-top">
        <div className="flex items-center justify-between h-16 px-3">
          <IconButton
            icon="chevron-down"
            label="Zminimalizuj trening (trwa dalej)"
            onClick={() => router.push("/pulpit")}
          />
          <button
            type="button"
            className="text-center min-w-0"
            onClick={onOpenList}
            aria-label="Lista ćwiczeń"
          >
            <span className="block text-[12px] text-muted truncate max-w-[180px]">{w.tytul}</span>
            <span className="num block text-[22px] leading-none">{formatClock(elapsedMs)}</span>
          </button>
          <Button variant="secondary" onClick={onFinish}>
            Zakończ
          </Button>
        </div>
        <div className="flex gap-1.5 px-4 pb-3" aria-hidden>
          {w.cwiczenia.map((c, i) => {
            const p = exProgress(c);
            const color = p.all
              ? "bg-lime"
              : i === currentIndex
                ? "bg-lime/55"
                : p.done > 0
                  ? "bg-lime/30"
                  : "bg-line-strong";
            return (
              <button
                key={c.id}
                type="button"
                tabIndex={-1}
                onClick={() => onSelect(c.id)}
                className={cx("h-1.5 flex-1 rounded-full", color)}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}
