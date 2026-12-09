/**
 * IndexedDB (Dexie) – osobna baza na konto: `seria_<userId>` (dane nie mieszają się między kontami).
 * Schemat wersjonowany. Przechowujemy: pakiet offline, cache zapytań, treningi lokalne i kolejkę mutacji (outbox).
 * Uwaga: IndexedDB NIE jest automatycznie szyfrowana – nie zapisujemy tu haseł ani tokenów.
 */
import Dexie, { type Table } from "dexie";
import type { WorkoutDTO, FinishSummary } from "@/server/workouts";

export type LocalWorkout = WorkoutDTO & {
  /** stan lokalny: aktywny (bieżący), odlozony (konflikt z innym urządzeniem), archiwum (zakończony lokalnie) */
  lokalnie: "aktywny" | "odlozony" | "archiwum";
  podsumowanie?: FinishSummary | null;
  zmieniono_lokalnie: number;
};

export type OutboxStatus = "oczekuje" | "konflikt" | "blad" | "wstrzymane";

export interface OutboxEntry {
  seq?: number;
  client_mutation_id: string;
  typ: string;
  dane: Record<string, unknown>;
  czas: string;
  baza_wersja: number | null;
  workout_id: string;
  /** klucz scalania kolejnych zmian tej samej serii/notatki przed wysłaniem */
  scal?: string | null;
  status: OutboxStatus;
  wysylane?: boolean;
  proby: number;
  blad?: { code: string; message: string; details?: unknown } | null;
}

export interface KV {
  key: string;
  value: unknown;
  zmieniono: number;
}

export class SeriaDB extends Dexie {
  kv!: Table<KV, string>;
  workouts!: Table<LocalWorkout, string>;
  outbox!: Table<OutboxEntry, number>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({
      kv: "key",
      workouts: "id, lokalnie, status",
      outbox: "++seq, workout_id, status, scal",
    });
  }
}

const cache = new Map<string, SeriaDB>();

export function dbName(userId: string) {
  return `seria_${userId}`;
}

export function getDb(userId: string): SeriaDB {
  let db = cache.get(userId);
  if (!db) {
    db = new SeriaDB(dbName(userId));
    cache.set(userId, db);
  }
  return db;
}

export async function deleteUserDb(userId: string) {
  const db = cache.get(userId);
  if (db) {
    db.close();
    cache.delete(userId);
  }
  await Dexie.delete(dbName(userId));
}

export async function kvGet<T>(db: SeriaDB, key: string): Promise<T | undefined> {
  const r = await db.kv.get(key);
  return r?.value as T | undefined;
}
export async function kvSet(db: SeriaDB, key: string, value: unknown) {
  await db.kv.put({ key, value, zmieniono: Date.now() });
}

// ostatnio zalogowany użytkownik (bez sekretów) – pozwala otworzyć aplikację offline
const LAST_USER = "seria_ostatni_uzytkownik";
export interface CachedUser {
  id: string;
  email: string;
  nazwa_wyswietlana: string;
  rola: "uzytkownik" | "admin";
  status: string;
  cel_tygodniowy: number;
  strefa_czasowa: string;
  przerwa_domyslna_s: number;
  utworzono: string;
}
export function saveLastUser(u: CachedUser) {
  try {
    localStorage.setItem(LAST_USER, JSON.stringify(u));
  } catch {
    /* tryb prywatny – trudno */
  }
}
export function readLastUser(): CachedUser | null {
  try {
    const s = localStorage.getItem(LAST_USER);
    return s ? (JSON.parse(s) as CachedUser) : null;
  } catch {
    return null;
  }
}
export function clearLastUser() {
  try {
    localStorage.removeItem(LAST_USER);
  } catch {
    /* ignoruj */
  }
}
