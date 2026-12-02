"use client";

/** Krótkie powiadomienia (toasty) z kontekstem React. */
import clsx from "clsx";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Icon } from "./icon";

interface ToastItem {
  id: number;
  tone: "ok" | "error" | "info";
  text: string;
}
const ToastCtx = createContext<(text: string, tone?: ToastItem["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: ToastItem["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-2), { id, tone, text }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[calc(96px+env(safe-area-inset-bottom))] lg:bottom-6 flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={clsx(
              "pointer-events-auto rounded-[12px] px-4 py-3 text-[14px] font-medium shadow-2xl border flex items-center gap-2.5",
              t.tone === "ok" && "bg-lime-soft border-lime/30 text-lime",
              t.tone === "error" && "bg-red-soft border-red/30 text-red",
              t.tone === "info" && "bg-raised border-line text-ink",
            )}
          >
            <Icon name={t.tone === "ok" ? "check" : t.tone === "error" ? "alert" : "info"} size={18} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
