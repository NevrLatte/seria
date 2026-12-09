"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useUser } from "@/components/providers/session";
import { getDb, kvGet, kvSet, type LocalWorkout, type OutboxEntry, type SeriaDB } from "@/lib/offline/db";
import type { OfflinePackage } from "@/lib/types";

export function useLocalDb(): SeriaDB {
  const user = useUser();
  return useMemo(() => getDb(user.id), [user.id]);
}

/** undefined = wczytywanie, null = brak */
export function useActiveWorkout(db: SeriaDB): LocalWorkout | null | undefined {
  return useLiveQuery(
    async () => (await db.workouts.where("lokalnie").equals("aktywny").first()) ?? null,
    [db],
  );
}

export function useShelvedWorkouts(db: SeriaDB) {
  return useLiveQuery(() => db.workouts.where("lokalnie").equals("odlozony").toArray(), [db]) ?? [];
}

export function usePackage(db: SeriaDB): OfflinePackage | null | undefined {
  return useLiveQuery(async () => (await kvGet<OfflinePackage>(db, "pakiet")) ?? null, [db]);
}

export function useOutboxProblems(db: SeriaDB): OutboxEntry[] {
  return (
    useLiveQuery(
      () => db.outbox.filter((e) => e.status === "konflikt" || e.status === "blad").toArray(),
      [db],
    ) ?? []
  );
}

export function usePendingFor(db: SeriaDB, workoutId: string | null | undefined) {
  return (
    useLiveQuery(
      async () => (workoutId ? db.outbox.where("workout_id").equals(workoutId).count() : 0),
      [db, workoutId],
    ) ?? 0
  );
}

// ───────── Minutnik przerwy – czas końca zapisany absolutnie (odporny na uśpienie karty i przeładowanie) ─────────

export interface RestState {
  koniec: number;
  dlugosc: number;
  cwiczenie_id: string | null;
}

export function useRest(db: SeriaDB) {
  const rest = useLiveQuery(async () => (await kvGet<RestState | null>(db, "przerwa")) ?? null, [db]);
  const now = useNow(rest ? 250 : null);
  const left = rest ? Math.max(0, Math.ceil((rest.koniec - now) / 1000)) : 0;
  const finishedRef = useRef<number | null>(null);
  const [justFinished, setJustFinished] = useState(false);

  useEffect(() => {
    if (!rest) return;
    if (left === 0 && finishedRef.current !== rest.koniec) {
      finishedRef.current = rest.koniec;
      setJustFinished(true);
      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        /* brak wibracji */
      }
      const t = setTimeout(() => {
        setJustFinished(false);
        void kvSet(db, "przerwa", null);
      }, 4000);
      return () => clearTimeout(t);
    }
  }, [left, rest, db]);

  return {
    rest,
    left,
    justFinished,
    start: (seconds: number, cwiczenie_id: string | null) => {
      if (seconds <= 0) return kvSet(db, "przerwa", null);
      setJustFinished(false);
      return kvSet(db, "przerwa", {
        koniec: Date.now() + seconds * 1000,
        dlugosc: seconds,
        cwiczenie_id,
      } satisfies RestState);
    },
    adjust: (delta: number) => {
      if (!rest) return;
      const koniec = Math.max(Date.now(), rest.koniec + delta * 1000);
      return kvSet(db, "przerwa", { ...rest, koniec, dlugosc: Math.max(1, rest.dlugosc + delta) });
    },
    skip: () => kvSet(db, "przerwa", null),
  };
}

export function useNow(intervalMs: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (intervalMs === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    const vis = () => setNow(Date.now());
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [intervalMs]);
  return now;
}

/** Utrzymanie włączonego ekranu podczas treningu (jeśli przeglądarka wspiera). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const req = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        /* odmowa – ignorujemy */
      }
    };
    void req();
    const vis = () => {
      if (document.visibilityState === "visible") void req();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      void lock?.release().catch(() => undefined);
    };
  }, [enabled]);
}
