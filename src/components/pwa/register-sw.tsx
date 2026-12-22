"use client";

import { useEffect, useState } from "react";
import "./install"; // nasłuch beforeinstallprompt od startu aplikacji

/** Rejestracja service workera (tylko produkcja lub ?sw=1 w dev). Nowa wersja aktywuje się po zamknięciu kart. */
export function RegisterSW() {
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    const onReady = () => setUpdate(true);
    window.addEventListener("seria:update-ready", onReady);
    return () => window.removeEventListener("seria:update-ready", onReady);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const enabled =
      process.env.NODE_ENV === "production" ||
      new URLSearchParams(location.search).has("sw") ||
      localStorage.getItem("seria_sw") === "1";
    if (!enabled) return;
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          // po aktywacji poproś o rozgrzanie pamięci podręcznej ekranów aplikacji
          const warm = () => navigator.serviceWorker.controller?.postMessage({ type: "warm" });
          if (navigator.serviceWorker.controller) warm();
          else navigator.serviceWorker.addEventListener("controllerchange", warm, { once: true });
          reg.addEventListener("updatefound", () => {
            const nw = reg.installing;
            nw?.addEventListener("statechange", () => {
              if (nw.state === "installed" && navigator.serviceWorker.controller)
                window.dispatchEvent(new CustomEvent("seria:update-ready"));
            });
          });
        })
        .catch(() => {
          /* brak SW nie blokuje aplikacji */
        });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  if (!update) return null;
  const apply = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg?.waiting) return location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    reg.waiting.postMessage({ type: "skip-waiting" });
  };
  return (
    <div
      role="status"
      className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[104px] lg:bottom-6 w-[calc(100%-32px)] max-w-[440px] rounded-[14px] border border-line-strong bg-raised px-4 py-3 flex items-center gap-3 shadow-2xl"
    >
      <span className="text-[14px] flex-1">Dostępna jest nowa wersja SERIA.</span>
      <button type="button" className="text-muted text-[14px] px-2 py-1" onClick={() => setUpdate(false)}>
        Później
      </button>
      <button
        type="button"
        className="bg-lime text-lime-ink font-semibold text-[14px] rounded-[10px] px-3 py-1.5"
        onClick={() => void apply()}
      >
        Odśwież
      </button>
    </div>
  );
}
