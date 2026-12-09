/** TanStack Query: klient + utrwalanie cache w IndexedDB konta (bez zapytań administracyjnych). */
import { QueryClient, type Query } from "@tanstack/react-query";
import {
  persistQueryClient,
  type Persister,
  type PersistedClient,
} from "@tanstack/react-query-persist-client";
import { ApiClientError } from "./api";
import { getDb, kvGet, kvSet } from "./offline/db";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: "offlineFirst",
        staleTime: 30_000,
        gcTime: 7 * 86400_000,
        refetchOnWindowFocus: true,
        retry: (count, err) => {
          if (err instanceof ApiClientError && (err.status === 0 || (err.status >= 400 && err.status < 500)))
            return false;
          return count < 2;
        },
      },
      mutations: { networkMode: "online", retry: false },
    },
  });
}

const PERSIST_KEY = "rq";
const BUSTER = "seria-1";

function persister(userId: string): Persister {
  const db = getDb(userId);
  return {
    persistClient: (c: PersistedClient) => kvSet(db, PERSIST_KEY, c),
    restoreClient: () => kvGet<PersistedClient>(db, PERSIST_KEY),
    removeClient: async () => {
      await db.kv.delete(PERSIST_KEY);
    },
  };
}

const shouldPersist = (q: Query) => {
  const k = q.queryKey[0];
  return q.state.status === "success" && typeof k === "string" && !k.startsWith("admin");
};

/** Podłącza utrwalanie cache dla konta; zwraca funkcję odłączającą i obietnicę przywrócenia. */
export function attachPersistence(qc: QueryClient, userId: string) {
  const [unsubscribe, restored] = persistQueryClient({
    queryClient: qc,
    persister: persister(userId),
    maxAge: 14 * 86400_000,
    buster: BUSTER,
    dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
  });
  return { unsubscribe, restored };
}
