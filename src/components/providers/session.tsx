"use client";

/**
 * Sesja po stronie klienta.
 * Źródłem prawdy jest serwer (/api/auth/session, ciasteczko HttpOnly) – w przeglądarce nie trzymamy żadnych tokenów.
 */
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiClientError, api } from "@/lib/api";
import { makeQueryClient } from "@/lib/query";
import { ToastProvider } from "@/components/ui";
import type { PublicUser } from "@/server/auth";

export type SessionUser = PublicUser;

interface SessionCtx {
  user: SessionUser | null;
  /** loading – sprawdzanie sesji; ok – zalogowany; offline – brak sieci; anon – niezalogowany */
  state: "loading" | "ok" | "offline" | "anon";
  setUser: (u: SessionUser) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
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

  const setUser = useCallback(
    (u: SessionUser) => {
      // inne konto niż dotąd: dane w cache należą do poprzedniego użytkownika
      setUserState((prev) => {
        if (prev && prev.id !== u.id) qc.clear();
        return u;
      });
      setState("ok");
    },
    [qc],
  );

  const check = useCallback(async () => {
    try {
      const res = await api.get<{ user: SessionUser }>("/api/auth/session");
      setUser(res.user);
    } catch (e) {
      qc.clear();
      setUserState(null);
      setState(e instanceof ApiClientError && e.offline ? "offline" : "anon");
    }
  }, [qc, setUser]);

  useEffect(() => {
    void check();
  }, [check]);

  // po odzyskaniu sieci albo odpowiedzi 401 sprawdzamy sesję ponownie
  useEffect(() => {
    const online = () => {
      if (state === "offline") void check();
    };
    const unauthorized = () => {
      if (state === "ok") void check();
    };
    window.addEventListener("online", online);
    window.addEventListener("seria:unauthorized", unauthorized);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("seria:unauthorized", unauthorized);
    };
  }, [check, state]);

  const logout = useCallback(async () => {
    await api.post("/api/auth/logout").catch(() => undefined);
    qc.clear();
    setUserState(null);
    setState("anon");
    router.replace("/logowanie");
  }, [qc, router]);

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

export const PUBLIC_PATHS = ["/logowanie", "/rejestracja", "/reset-hasla", "/nowe-haslo", "/weryfikacja"];
export function isPublicPath(p: string) {
  return PUBLIC_PATHS.some((x) => p === x || p.startsWith(x + "/"));
}
