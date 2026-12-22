"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar, Banner, Button, Icon, Logo, Modal, Spinner, cx, type IconName } from "@/components/ui";
import { isPublicPath, useOnline, useSession } from "@/components/providers/session";
import { getSyncState, subscribeSync, syncNow, type SyncState } from "@/lib/offline/sync";
import { formatTime, plural } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  match?: string[];
}

export const NAV: NavItem[] = [
  { href: "/pulpit", label: "Pulpit", icon: "home" },
  { href: "/trening", label: "Trening", icon: "play" },
  { href: "/cwiczenia", label: "Ćwiczenia", icon: "dumbbell" },
  { href: "/gotowe-plany", label: "Gotowe plany", icon: "layout" },
  { href: "/moje-plany", label: "Moje plany", icon: "pencil" },
  { href: "/historia", label: "Historia", icon: "history" },
  { href: "/postepy", label: "Postępy", icon: "chart" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSync, getSyncState, getSyncState);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, state } = useSession();
  const pathname = usePathname() ?? "/";
  const [logoutOpen, setLogoutOpen] = useState(false);

  if (isPublicPath(pathname)) return <>{children}</>;

  if (!user) {
    if (state === "offline") return <OfflineNoUser />;
    return (
      <div className="min-h-dvh flex items-center justify-center" role="status" aria-label="Ładowanie">
        <Spinner size={28} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:pl-[248px]">
      <Sidebar onLogout={() => setLogoutOpen(true)} />
      <main
        id="tresc"
        className="px-4 pt-6 pb-[104px] sm:px-6 lg:px-10 lg:pt-10 lg:pb-14 max-w-[1240px] safe-top"
      >
        <SessionBanner />
        {children}
      </main>
      <TabBar />
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
      <LogoutListener onOpen={() => setLogoutOpen(true)} />
    </div>
  );
}

function LogoutListener({ onOpen }: { onOpen: () => void }) {
  useEffect(() => {
    window.addEventListener("seria:logout", onOpen);
    return () => window.removeEventListener("seria:logout", onOpen);
  }, [onOpen]);
  return null;
}

export function requestLogout() {
  window.dispatchEvent(new CustomEvent("seria:logout"));
}

function Sidebar({ onLogout }: { onLogout: () => void }) {
  const pathname = usePathname() ?? "/";
  const { user } = useSession();
  return (
    <aside
      className="hidden lg:flex fixed inset-y-0 left-0 w-[248px] flex-col bg-surface border-r border-line px-3.5 py-6 z-30"
      aria-label="Nawigacja główna"
    >
      <Link href="/pulpit" className="px-3 mb-7 inline-flex">
        <Logo size={26} />
      </Link>
      <nav className="flex flex-col gap-1">
        {NAV.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex items-center gap-3 h-11 px-3 rounded-[10px] text-[15px] font-medium transition-colors",
                active ? "bg-lime text-lime-ink font-semibold" : "text-ink/90 hover:bg-raised",
              )}
            >
              <Icon name={n.icon === "play" ? "play-fill" : n.icon} size={19} />
              {n.label}
            </Link>
          );
        })}
        {user?.rola === "admin" && (
          <>
            <p className="px-3 mt-6 mb-2 text-[11px] font-semibold tracking-[0.08em] text-faint uppercase">
              Administracja
            </p>
            <Link
              href="/admin"
              aria-current={isActive(pathname, "/admin") ? "page" : undefined}
              className={cx(
                "flex items-center gap-3 h-11 px-3 rounded-[10px] text-[15px] font-medium transition-colors",
                isActive(pathname, "/admin")
                  ? "bg-lime text-lime-ink font-semibold"
                  : "text-ink/90 hover:bg-raised",
              )}
            >
              <Icon name="shield" size={19} />
              Panel admina
            </Link>
          </>
        )}
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <SyncIndicator variant="sidebar" />
        <div className="flex items-center gap-3 rounded-[12px] bg-card px-3 py-3">
          <Link href="/ustawienia" aria-label="Ustawienia konta" className="shrink-0">
            <Avatar name={user?.nazwa_wyswietlana ?? "?"} size={36} />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href="/ustawienia" className="block truncate text-[14px] font-semibold hover:underline">
              {user?.nazwa_wyswietlana}
            </Link>
            <button type="button" onClick={onLogout} className="text-[13px] text-lime hover:underline">
              Wyloguj
            </button>
          </div>
          <Link
            href="/ustawienia"
            aria-label="Ustawienia"
            className="text-muted hover:text-ink p-1.5 rounded-lg"
          >
            <Icon name="settings" size={18} />
          </Link>
        </div>
      </div>
    </aside>
  );
}

function TabBar() {
  const pathname = usePathname() ?? "/";
  const items: NavItem[] = [
    { href: "/pulpit", label: "Pulpit", icon: "home" },
    { href: "/cwiczenia", label: "Ćwiczenia", icon: "dumbbell" },
    { href: "/trening", label: "Trening", icon: "play-fill" },
    { href: "/historia", label: "Historia", icon: "history" },
    { href: "/postepy", label: "Postępy", icon: "chart" },
  ];
  return (
    <nav
      aria-label="Nawigacja dolna"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-line safe-bottom"
    >
      <ul className="grid grid-cols-5 h-[72px] items-center max-w-[640px] mx-auto">
        {items.map((n) => {
          const active = isActive(pathname, n.href);
          if (n.href === "/trening")
            return (
              <li key={n.href} className="flex justify-center">
                <Link
                  href={n.href}
                  aria-label="Trening – rozpocznij lub kontynuuj"
                  aria-current={active ? "page" : undefined}
                  className="w-[60px] h-[56px] rounded-[16px] bg-lime text-lime-ink inline-flex items-center justify-center shadow-[0_6px_20px_rgba(200,242,90,0.18)] active:scale-95 transition-transform"
                >
                  <Icon name="play-fill" size={26} />
                </Link>
              </li>
            );
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex flex-col items-center gap-1 py-1 text-[12px] font-medium",
                  active ? "text-lime" : "text-muted hover:text-ink",
                )}
              >
                <Icon name={n.icon} size={22} />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Nagłówek strony aplikacji – na telefonie z awatarem (menu konta) i wskaźnikiem synchronizacji. */
export function AppHeader({
  title,
  sub,
  eyebrow,
  actions,
  back,
}: {
  title: ReactNode;
  sub?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-6 lg:mb-7">
      {back && (
        <Link
          href={back.href}
          className="inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-ink mb-3"
        >
          <Icon name="chevron-left" size={18} />
          {back.label}
        </Link>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="text-[14px] text-muted mb-1.5">{eyebrow}</div>}
          <h1 className="h-display text-[34px] sm:text-[40px] lg:text-[44px] break-words">{title}</h1>
          {sub && <div className="text-muted mt-2 text-[15px]">{sub}</div>}
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {actions && <div className="hidden sm:flex flex-wrap gap-2.5 justify-end">{actions}</div>}
          <div className="lg:hidden flex items-center gap-2">
            <SyncIndicator variant="compact" />
            <AccountMenu />
          </div>
        </div>
      </div>
      {actions && <div className="sm:hidden flex flex-wrap gap-2.5 mt-4">{actions}</div>}
    </header>
  );
}

function AccountMenu() {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  if (!user) return null;
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const links: { href: string; label: string; icon: IconName }[] = [
    { href: "/moje-plany", label: "Moje plany", icon: "pencil" },
    { href: "/gotowe-plany", label: "Gotowe plany", icon: "layout" },
    { href: "/ustawienia", label: "Ustawienia konta", icon: "settings" },
    ...(user.rola === "admin" ? [{ href: "/admin", label: "Panel admina", icon: "shield" as IconName }] : []),
  ];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Menu konta"
        aria-haspopup="dialog"
        className="rounded-full"
      >
        <Avatar name={user.nazwa_wyswietlana} size={44} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={user.nazwa_wyswietlana} sheet>
        <p className="text-muted text-[14px] -mt-2 mb-4 truncate">{user.email}</p>
        <ul className="flex flex-col gap-1">
          {links.map((l) => (
            <li key={l.href}>
              <button
                type="button"
                onClick={() => go(l.href)}
                className="w-full flex items-center gap-3 h-12 px-3 rounded-[10px] hover:bg-raised text-left"
              >
                <Icon name={l.icon} size={20} className="text-muted" />
                <span className="flex-1">{l.label}</span>
                <Icon name="chevron-right" size={18} className="text-faint" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                requestLogout();
              }}
              className="w-full flex items-center gap-3 h-12 px-3 rounded-[10px] hover:bg-raised text-left text-red"
            >
              <Icon name="logout" size={20} />
              Wyloguj
            </button>
          </li>
        </ul>
      </Modal>
    </>
  );
}

export function SyncIndicator({ variant }: { variant: "sidebar" | "compact" }) {
  const s = useSyncState();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const offline = !online || s.status === "offline";
  let icon: IconName = "cloud-check";
  let label = "Zsynchronizowano";
  let tone = "text-muted";
  if (s.status === "syncing") {
    icon = "refresh";
    label = "Synchronizacja…";
  } else if (s.status === "conflict") {
    icon = "alert";
    label = "Wymaga decyzji";
    tone = "text-orange";
  } else if (s.status === "auth") {
    icon = "alert";
    label = "Zaloguj się ponownie";
    tone = "text-orange";
  } else if (offline) {
    icon = "wifi-off";
    label = s.pending
      ? `Offline · ${s.pending} ${plural(s.pending, "zmiana", "zmiany", "zmian")}`
      : "Offline";
    tone = "text-orange";
  } else if (s.status === "error") {
    icon = "alert";
    label = "Błąd synchronizacji";
    tone = "text-red";
  } else if (s.pending > 0) {
    icon = "cloud";
    label = `Do wysłania: ${s.pending}`;
  }
  const quiet = variant === "compact" && icon === "cloud-check" && !offline;
  if (quiet) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Stan synchronizacji: ${label}`}
        className={cx(
          "inline-flex items-center gap-2 rounded-full transition-colors hover:bg-raised",
          variant === "sidebar"
            ? "px-3 h-9 text-[13px] self-start"
            : "w-10 h-10 justify-center bg-card border border-line",
          tone,
        )}
      >
        <Icon
          name={icon}
          size={variant === "sidebar" ? 16 : 18}
          className={s.status === "syncing" ? "animate-spin" : undefined}
        />
        {variant === "sidebar" && <span>{label}</span>}
      </button>
      <SyncDialog open={open} onClose={() => setOpen(false)} label={label} offline={offline} />
    </>
  );
}

function SyncDialog({
  open,
  onClose,
  label,
  offline,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  offline: boolean;
}) {
  const s = useSyncState();
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Synchronizacja">
      <dl className="grid grid-cols-2 gap-y-3 text-[14px] mb-5">
        <dt className="text-muted">Stan</dt>
        <dd className="text-right font-medium">{label}</dd>
        <dt className="text-muted">Zmiany do wysłania</dt>
        <dd className="text-right font-medium">{s.pending}</dd>
        <dt className="text-muted">Ostatnia synchronizacja</dt>
        <dd className="text-right font-medium">{s.lastSync ? formatTime(new Date(s.lastSync)) : "—"}</dd>
      </dl>
      {s.message && (
        <div className="mb-4">
          <Banner tone="orange" icon="alert">
            {s.message}
          </Banner>
        </div>
      )}
      <p className="text-muted text-[13px] mb-5">
        Zmiany z treningu zapisują się najpierw na tym urządzeniu, a potem automatycznie trafiają na serwer –
        po odzyskaniu sieci, po powrocie do aplikacji i po każdej zmianie.
      </p>
      <div className="flex flex-wrap gap-2.5 justify-end">
        {s.status === "conflict" && (
          <Link
            href="/trening"
            onClick={onClose}
            className="inline-flex items-center h-11 px-4 rounded-[12px] border border-line-strong font-semibold"
          >
            Rozwiąż konflikt
          </Link>
        )}
        {s.status === "auth" && (
          <Link
            href="/logowanie?next=/trening"
            onClick={onClose}
            className="inline-flex items-center h-11 px-4 rounded-[12px] border border-line-strong font-semibold"
          >
            Zaloguj się
          </Link>
        )}
        <Button
          icon="refresh"
          loading={busy}
          disabled={offline}
          onClick={async () => {
            setBusy(true);
            await syncNow();
            setBusy(false);
          }}
        >
          Synchronizuj teraz
        </Button>
      </div>
    </Modal>
  );
}

function SessionBanner() {
  const { state } = useSession();
  if (state === "offline")
    return (
      <div className="mb-5">
        <Banner tone="orange" icon="wifi-off">
          Jesteś offline. Możesz prowadzić trening – zmiany wyślemy po odzyskaniu połączenia. Pozostałe dane
          pochodzą z pamięci urządzenia.
        </Banner>
      </div>
    );
  if (state === "expired")
    return (
      <div className="mb-5">
        <Banner
          tone="orange"
          icon="alert"
          action={
            <Link href="/logowanie?next=/trening" className="font-semibold underline whitespace-nowrap">
              Zaloguj się
            </Link>
          }
        >
          Sesja wygasła. Zapisane na tym urządzeniu zmiany czekają – zaloguj się ponownie, aby je wysłać.
        </Banner>
      </div>
    );
  return null;
}

function OfflineNoUser() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <Logo size={30} className="mb-8" />
        <span className="w-14 h-14 rounded-full bg-orange-soft text-orange inline-flex items-center justify-center mb-4">
          <Icon name="wifi-off" size={26} />
        </span>
        <h1 className="text-[20px] font-semibold mb-2">Brak połączenia</h1>
        <p className="text-muted">
          Pierwsze logowanie na tym urządzeniu wymaga internetu. Po zalogowaniu aplikacja działa także
          offline.
        </p>
        <Button className="mt-6" icon="refresh" onClick={() => location.reload()}>
          Spróbuj ponownie
        </Button>
      </div>
    </div>
  );
}

function LogoutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!open) {
      setPending(null);
      setOffline(false);
    }
  }, [open]);
  const run = async (force: boolean) => {
    setBusy(true);
    const r = await logout({ force });
    setBusy(false);
    if (r.ok) onClose();
    else if (r.offline) setOffline(true);
    else if (r.pending) setPending(r.pending);
  };
  return (
    <Modal open={open} onClose={onClose} title={pending ? "Niewysłane zmiany" : "Wylogować się?"}>
      {offline ? (
        <Banner tone="orange" icon="wifi-off">
          Jesteś offline. Wylogowanie wymaga połączenia, aby unieważnić sesję na serwerze. Spróbuj ponownie po
          odzyskaniu sieci.
        </Banner>
      ) : pending ? (
        <div className="space-y-3 text-[14px]">
          <Banner tone="orange" icon="alert">
            Na tym urządzeniu jest {pending}{" "}
            {plural(pending, "niewysłana zmiana", "niewysłane zmiany", "niewysłanych zmian")} z treningu.
          </Banner>
          <p className="text-muted">
            Wylogowanie usunie dane konta z tego urządzenia (w tym niewysłane zmiany). Najlepiej poczekaj na
            połączenie i synchronizację albo rozwiąż konflikt na ekranie treningu.
          </p>
        </div>
      ) : (
        <p className="text-muted text-[14px]">
          Najpierw wyślemy zaległe zmiany, a potem usuniemy dane konta z pamięci tego urządzenia.
        </p>
      )}
      <div className="flex flex-wrap gap-2.5 justify-end mt-6">
        <Button variant="secondary" onClick={onClose}>
          Anuluj
        </Button>
        {pending ? (
          <Button variant="danger" loading={busy} onClick={() => run(true)}>
            Wyloguj i usuń zmiany
          </Button>
        ) : (
          <Button loading={busy} onClick={() => run(false)} icon="logout">
            Wyloguj
          </Button>
        )}
      </div>
    </Modal>
  );
}
