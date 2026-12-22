"use client";

/**
 * Sesja po stronie klienta.
 * - Źródłem prawdy jest serwer (/api/auth/session, ciasteczko HttpOnly).
 * - Offline: używamy ostatnio zalogowanego użytkownika (bez sekretów) i lokalnej bazy konta.
 * - Każde konto ma osobną bazę IndexedDB i osobny cache zapytań.
 */
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiClientError, api } from "@/lib/api";
import { attachPersistence, makeQueryClient } from "@/lib/query";
import {
  clearLastUser,
  deleteUserDb,
  getDb,
  readLastUser,
  saveLastUser,
  type CachedUser,
} from "@/lib/offline/db";
import { cleanupLocal, configureSync, refreshPackage, syncNow, syncSoon } from "@/lib/offline/sync";
import { ToastProvider } from "@/components/ui";

export type SessionUser = CachedUser;

interface SessionCtx {
  user: SessionUser | null;
  /** loading – sprawdzanie sesji; ok – zalogowany; offline – brak sieci, dane lokalne; expired – sesja wygasła (są dane lokalne); anon */
  state: "loading" | "ok" | "offline" | "expired" | "anon";
  setUser: (u: SessionUser) => void;
  refresh: () => Promise<void>;
  logout: (opts?: { force?: boolean }) => Promise<{ ok: boolean; pending?: number; offline?: boolean }>;
}

const Ctx = createContext<SessionCtx | null>(null);

export function useSession() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSession poza SessionProvider");
  return c;
}

/** Użytkownik wymagany (w obrębie AppShell zawsze ustawiony). */
export function useUser(): SessionUser {
  const { user } = useSession();
  if (!user) throw new Error("Brak użytkownika");
  return user;
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [qc] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <SessionProvider>{children}</SessionProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUserState] = useState<SessionUser | null>(null);
  const [state, setState] = useState<SessionCtx["state"]>("loading");
  const attached = useRef<{ id: string; unsubscribe: () => void } | null>(null);

  const attach = useCallback(
    (u: SessionUser) => {
      if (attached.current?.id === u.id) return;
      attached.current?.unsubscribe();
      qc.clear();
      const { unsubscribe } = attachPersistence(qc, u.id);
      attached.current = { id: u.id, unsubscribe };
      configureSync(u.id, () => {
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "pakiet" });
      });
    },
    [qc],
  );

  const setUser = useCallback(
    (u: SessionUser) => {
      saveLastUser(u);
      attach(u);
      setUserState(u);
      setState("ok");
    },
    [attach],
  );

  const check = useCallback(async () => {
    const cached = readLastUser();
    try {
      const res = await api.get<{ user: SessionUser }>("/api/auth/session");
      if (cached && cached.id !== res.user.id) attached.current = null;
      setUser(res.user);
      void refreshPackage(res.user.id).then(() => qc.invalidateQueries({ queryKey: ["pakiet"] }));
      syncSoon(500);
      void cleanupLocal(res.user.id);
    } catch (e) {
      if (e instanceof ApiClientError && e.offline && cached) {
        attach(cached);
        setUserState(cached);
        setState("offline");
        return;
      }
      if (e instanceof ApiClientError && e.status === 401 && cached) {
        // sesja wygasła: jeśli na urządzeniu są niewysłane zmiany, pokazujemy je i prosimy o ponowne logowanie
        const pending = await getDb(cached.id)
          .outbox.count()
          .catch(() => 0);
        if (pending > 0) {
          attach(cached);
          setUserState(cached);
          setState("expired");
          return;
        }
        clearLastUser();
      }
      attached.current?.unsubscribe();
      attached.current = null;
      configureSync(null);
      qc.clear();
      setUserState(null);
      setState(e instanceof ApiClientError && e.offline ? "offline" : "anon");
    }
  }, [attach, qc, setUser]);

  useEffect(() => {
    void check();
  }, [check]);

  // wyzwalacze synchronizacji
  useEffect(() => {
    const online = () => {
      if (state === "offline") void check();
      else syncSoon(300);
    };
    const vis = () => {
      if (document.visibilityState === "visible") syncSoon(300);
    };
    const unauthorized = () => {
      if (state === "ok") void check();
    };
    window.addEventListener("online", online);
    window.addEventListener("focus", vis);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("seria:unauthorized", unauthorized);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("focus", vis);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("seria:unauthorized", unauthorized);
    };
  }, [check, state]);

  const logout = useCallback(
    async (opts: { force?: boolean } = {}) => {
      const u = user;
      if (!u) return { ok: true };
      const db = getDb(u.id);
      if (!opts.force) {
        await syncNow().catch(() => undefined);
        const pending = await db.outbox.count();
        if (pending > 0) return { ok: false, pending };
      }
      try {
        await api.post("/api/auth/logout");
      } catch (e) {
        if (e instanceof ApiClientError && e.offline) return { ok: false, offline: true };
      }
      attached.current?.unsubscribe();
      attached.current = null;
      configureSync(null);
      qc.clear();
      await deleteUserDb(u.id).catch(() => undefined);
      clearLastUser();
      setUserState(null);
      setState("anon");
      router.replace("/logowanie");
      return { ok: true };
    },
    [qc, router, user],
  );

  const value = useMemo<SessionCtx>(
    () => ({ user, state, setUser, refresh: check, logout }),
    [user, state, setUser, check, logout],
  );

  // ochrona tras aplikacji: brak sesji → logowanie (z powrotem do bieżącej strony)
  useEffect(() => {
    if (state === "anon" && pathname && !isPublicPath(pathname)) {
      router.replace(`/logowanie?next=${encodeURIComponent(pathname + location.search)}`);
    }
  }, [state, pathname, router]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const PUBLIC_PATHS = [
  "/logowanie",
  "/rejestracja",
  "/reset-hasla",
  "/nowe-haslo",
  "/weryfikacja",
  "/offline",
];
export function isPublicPath(p: string) {
  return PUBLIC_PATHS.some((x) => p === x || p.startsWith(x + "/"));
}
