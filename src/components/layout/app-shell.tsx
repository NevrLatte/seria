"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar, Button, Icon, Logo, Modal, Spinner, cx, type IconName } from "@/components/ui";
import { isPublicPath, useSession } from "@/components/providers/session";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  match?: string[];
}

export const NAV: NavItem[] = [
  { href: "/pulpit", label: "Pulpit", icon: "home" },
  { href: "/cwiczenia", label: "Ćwiczenia", icon: "dumbbell" },
  { href: "/gotowe-plany", label: "Gotowe plany", icon: "layout" },
  { href: "/moje-plany", label: "Moje plany", icon: "pencil" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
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

function requestLogout() {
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
              <Icon name={n.icon} size={19} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-[12px] bg-card px-3 py-3">
          <Avatar name={user?.nazwa_wyswietlana ?? "?"} size={36} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold">{user?.nazwa_wyswietlana}</p>
            <button type="button" onClick={onLogout} className="text-[13px] text-lime hover:underline">
              Wyloguj
            </button>
          </div>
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
    { href: "/gotowe-plany", label: "Plany", icon: "layout" },
    { href: "/moje-plany", label: "Moje", icon: "pencil" },
  ];
  return (
    <nav
      aria-label="Nawigacja dolna"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-line safe-bottom"
    >
      <ul className="grid grid-cols-4 h-[72px] items-center max-w-[640px] mx-auto">
        {items.map((n) => {
          const active = isActive(pathname, n.href);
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
          SERIA potrzebuje połączenia z internetem. Sprawdź sieć i spróbuj ponownie.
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
  const run = async () => {
    setBusy(true);
    await logout();
    setBusy(false);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Wylogować się?">
      <p className="text-muted text-[14px]">Sesja na tym urządzeniu zostanie zakończona.</p>
      <div className="flex flex-wrap gap-2.5 justify-end mt-6">
        <Button variant="secondary" onClick={onClose}>
          Anuluj
        </Button>
        <Button loading={busy} onClick={run} icon="logout">
          Wyloguj
        </Button>
      </div>
    </Modal>
  );
}
