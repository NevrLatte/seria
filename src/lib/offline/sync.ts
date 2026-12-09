/**
 * Silnik synchronizacji (protokół v1).
 * 1. Każda zmiana: zapis lokalny + wpis w outbox w JEDNEJ transakcji IndexedDB.
 * 2. Wysyłka w kolejności `seq` paczkami ≤ 50 do POST /api/sync, z client_mutation_id (deduplikacja na serwerze).
 * 3. Wpis usuwany dopiero po potwierdzeniu (zastosowano | duplikat). Konflikt / odrzucenie blokuje kolejkę do decyzji użytkownika.
 * 4. Wyzwalacze: online, start, focus/visibilitychange, „Synchronizuj teraz”, każda lokalna zmiana; ponowienia z backoffem.
 */
import { apiFetch, ApiClientError } from "@/lib/api";
import { getDb, kvSet, type LocalWorkout, type OutboxEntry, type SeriaDB } from "./db";
import type { MutationResult, FinishSummary } from "@/server/workouts";
import type { OfflinePackage } from "@/server/stats";

export type SyncStatus = "idle" | "syncing" | "offline" | "error" | "auth" | "conflict";
export interface SyncState {
  status: SyncStatus;
  pending: number;
  lastSync: number | null;
  message?: string;
}

let state: SyncState = { status: "idle", pending: 0, lastSync: null };
const listeners = new Set<() => void>();
export function getSyncState() {
  return state;
}
export function subscribeSync(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function setState(p: Partial<SyncState>) {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

let currentUser: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let backoff = 0;
let running = false;
let onSynced: (() => void) | null = null;

export function configureSync(userId: string | null, afterSync?: () => void) {
  currentUser = userId;
  onSynced = afterSync ?? null;
  backoff = 0;
  if (userId) void refreshPending();
}

export async function refreshPending() {
  if (!currentUser) return;
  const db = getDb(currentUser);
  const all = await db.outbox.toArray();
  const pending = all.filter((e) => e.status === "oczekuje").length;
  const blocked = all.find((e) => e.status === "konflikt" || e.status === "blad");
  setState({
    pending: all.filter((e) => e.status !== "wstrzymane").length,
    ...(blocked
      ? { status: "conflict", message: blocked.blad?.message }
      : pending === 0 && state.status === "conflict"
        ? { status: "idle", message: undefined }
        : {}),
  });
}

export function syncSoon(delay = 250) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

function scheduleRetry() {
  backoff = Math.min(backoff ? backoff * 2 : 2000, 5 * 60_000);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), backoff);
}

async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  const locks =
    typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return fn();
  return locks.request(name, { ifAvailable: true }, async (lock) => (lock ? fn() : undefined));
}

export async function syncNow(): Promise<void> {
  const userId = currentUser;
  if (!userId || running) return;
  running = true;
  try {
    await withLock(`seria-sync-${userId}`, () => drain(userId));
  } finally {
    running = false;
  }
}

async function drain(userId: string) {
  const db = getDb(userId);
  let sentAny = false;
  for (let round = 0; round < 20; round++) {
    const entries = await db.outbox.orderBy("seq").toArray();
    const batch: OutboxEntry[] = [];
    for (const e of entries) {
      if (e.status === "wstrzymane") continue;
      if (e.status !== "oczekuje") break; // konflikt/błąd blokuje kolejne (zależne) operacje
      batch.push(e);
      if (batch.length >= 50) break;
    }
    if (batch.length === 0) break;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setState({ status: "offline" });
      await refreshPending();
      return;
    }
    setState({ status: "syncing" });
    await db.outbox.bulkUpdate(batch.map((e) => ({ key: e.seq!, changes: { wysylane: true } })));
    let res: { wyniki: MutationResult[] };
    try {
      res = await apiFetch<{ wyniki: MutationResult[] }>("/api/sync", {
        method: "POST",
        body: {
          wersja_protokolu: 1,
          mutacje: batch.map((e) => ({
            client_mutation_id: e.client_mutation_id,
            typ: e.typ,
            czas: e.czas,
            baza_wersja: e.baza_wersja,
            dane: e.dane,
          })),
        },
      });
    } catch (err) {
      await db.outbox.bulkUpdate(batch.map((e) => ({ key: e.seq!, changes: { proby: e.proby + 1 } })));
      if (err instanceof ApiClientError && err.status === 401) {
        setState({
          status: "auth",
          message: "Sesja wygasła – zaloguj się ponownie, aby wysłać zapisane dane.",
        });
      } else if (err instanceof ApiClientError && err.offline) {
        setState({ status: "offline" });
        scheduleRetry();
      } else {
        setState({ status: "error", message: err instanceof Error ? err.message : "Błąd synchronizacji" });
        scheduleRetry();
      }
      await refreshPending();
      return;
    }
    backoff = 0;
    sentAny = true;
    let stop = false;
    for (const r of res.wyniki) {
      const e = batch.find((b) => b.client_mutation_id === r.client_mutation_id);
      if (!e) continue;
      if (r.status === "zastosowano" || r.status === "duplikat") {
        await applySuccess(db, e, r.wynik);
      } else if (r.status === "konflikt" || r.status === "odrzucono") {
        await db.outbox.update(e.seq!, {
          status: r.status === "konflikt" ? "konflikt" : "blad",
          blad: r.blad,
          wysylane: false,
        });
        stop = true;
      }
    }
    // wpisy z paczki, które nie dostały wyniku (przerwane po konflikcie), wracają do kolejki
    await db.outbox
      .where("seq")
      .anyOf(batch.map((b) => b.seq!))
      .modify((x) => {
        x.wysylane = false;
      });
    if (stop) break;
  }
  await refreshPending();
  const blocked = (await db.outbox.toArray()).find((e) => e.status === "konflikt" || e.status === "blad");
  if (blocked) setState({ status: "conflict", message: blocked.blad?.message });
  else setState({ status: "idle", lastSync: Date.now(), message: undefined });
  if (sentAny && onSynced) onSynced();
}

async function applySuccess(db: SeriaDB, e: OutboxEntry, wynik: unknown) {
  const w = (wynik ?? {}) as Record<string, unknown>;
  await db.transaction("rw", db.outbox, db.workouts, async () => {
    await db.outbox.delete(e.seq!);
    const lw = await db.workouts.get(e.workout_id);
    if (!lw) return;
    switch (e.typ) {
      case "seria.zmien":
      case "seria.dodaj": {
        for (const c of lw.cwiczenia)
          for (const s of c.serie)
            if (s.id === e.dane.id) {
              if (typeof w.wersja === "number") s.wersja = w.wersja;
              if (typeof w.numer === "number" && e.typ === "seria.dodaj") s.numer = w.numer;
            }
        break;
      }
      case "trening.zakoncz":
        lw.status = "ukonczony";
        lw.podsumowanie = w as unknown as FinishSummary;
        lw.lokalnie = "archiwum";
        break;
      case "trening.przerwij":
        lw.status = "przerwany";
        lw.lokalnie = "archiwum";
        break;
      case "trening.anuluj":
        await db.workouts.delete(lw.id);
        return;
    }
    await db.workouts.put(lw);
  });
}

// ───────── Pakiet offline i uzgadnianie z serwerem ─────────

export async function refreshPackage(userId: string): Promise<OfflinePackage | null> {
  const db = getDb(userId);
  try {
    const res = await apiFetch<{ pakiet: OfflinePackage }>("/api/offline/package");
    await kvSet(db, "pakiet", res.pakiet);
    await reconcileActive(db, res.pakiet.aktywny_trening);
    return res.pakiet;
  } catch {
    return null;
  }
}

/** Uzgadnia lokalny aktywny trening z serwerowym (np. rozpoczętym na innym urządzeniu). */
async function reconcileActive(db: SeriaDB, server: OfflinePackage["aktywny_trening"]) {
  const local = await db.workouts.where("lokalnie").equals("aktywny").first();
  const pending = local ? await db.outbox.where("workout_id").equals(local.id).count() : 0;
  if (server) {
    if (!local || (local.id === server.id && pending === 0)) {
      await db.workouts.put({ ...server, lokalnie: "aktywny", zmieniono_lokalnie: Date.now() });
    } else if (local.id !== server.id && pending === 0) {
      // lokalny trening jest już na serwerze i nie jest aktywny – aktywny jest inny (z innego urządzenia)
      await db.workouts.update(local.id, { lokalnie: "archiwum" });
      await db.workouts.put({ ...server, lokalnie: "aktywny", zmieniono_lokalnie: Date.now() });
    }
    // lokalny trening z niewysłanym startem → kolejka zgłosi konflikt i użytkownik zdecyduje
  } else if (local && local.status === "w_toku" && pending === 0) {
    // serwer nie ma aktywnego treningu, a lokalny nie ma niewysłanych zmian → zakończony gdzie indziej
    const remote = await apiFetch<{ trening: LocalWorkout | null }>(`/api/workouts/${local.id}`).catch(
      () => null,
    );
    if (remote?.trening)
      await db.workouts.put({ ...remote.trening, lokalnie: "archiwum", zmieniono_lokalnie: Date.now() });
    else await db.workouts.delete(local.id);
  }
}

/** Sprzątanie: zakończone lokalne treningi bez oczekujących zmian, starsze niż 2 dni. */
export async function cleanupLocal(userId: string) {
  const db = getDb(userId);
  const old = await db.workouts.where("lokalnie").equals("archiwum").toArray();
  for (const w of old) {
    const pending = await db.outbox.where("workout_id").equals(w.id).count();
    if (!pending && Date.now() - w.zmieniono_lokalnie > 2 * 86400_000) await db.workouts.delete(w.id);
  }
}
