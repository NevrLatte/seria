"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { AppHeader, requestLogout } from "@/components/layout/app-shell";
import { useOnline, useSession, useUser } from "@/components/providers/session";
import { promptInstall, useInstallState } from "@/components/pwa/install";
import { Banner, Button, Card, Chip, Input, Modal, Select, useToast } from "@/components/ui";
import { useLocalDb, usePackage } from "@/features/workout/hooks";
import { api, downloadFile, errorMessage } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { formatDate, formatFullDateTime, formatTime, ROLA_LABEL } from "@/lib/format";
import { clearLastUser, deleteUserDb } from "@/lib/offline/db";
import { refreshPackage, syncNow } from "@/lib/offline/sync";
import type { PublicUser } from "@/lib/types";
import { changePasswordSchema, profileSchema } from "@/lib/validation";

const REST_OPTIONS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export function SettingsView() {
  return (
    <>
      <AppHeader title="Ustawienia" sub="Profil, bezpieczeństwo, aplikacja i Twoje dane." />
      <div className="grid gap-5 max-w-[880px]">
        <ProfileCard />
        <PasswordCard />
        <AppCard />
        <DataCard />
      </div>
    </>
  );
}

function Section({
  title,
  desc,
  children,
  id,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <Card className="p-5 lg:p-6" aria-labelledby={id}>
      <h2 id={id} className="text-[18px] font-bold">
        {title}
      </h2>
      {desc && <p className="text-muted text-[14px] mt-1">{desc}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function ProfileCard() {
  const user = useUser();
  const { setUser } = useSession();
  const toast = useToast();
  const qc = useQueryClient();
  const zones = useMemo(() => {
    try {
      return (
        (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.(
          "timeZone",
        ) ?? [user.strefa_czasowa]
      );
    } catch {
      return [user.strefa_czasowa];
    }
  }, [user.strefa_czasowa]);
  const form = useZodForm(profileSchema, {
    defaultValues: {
      nazwa_wyswietlana: user.nazwa_wyswietlana,
      cel_tygodniowy: user.cel_tygodniowy,
      strefa_czasowa: user.strefa_czasowa,
      przerwa_domyslna_s: user.przerwa_domyslna_s,
    },
  });
  const [err, setErr] = useState<string | null>(null);
  const e = form.formState.errors;
  const submit = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      const r = await api.patch<{ user: PublicUser }>("/api/profile", v);
      setUser(r.user);
      form.reset({
        nazwa_wyswietlana: r.user.nazwa_wyswietlana,
        cel_tygodniowy: r.user.cel_tygodniowy,
        strefa_czasowa: r.user.strefa_czasowa,
        przerwa_domyslna_s: r.user.przerwa_domyslna_s,
      });
      await qc.invalidateQueries();
      toast("Zapisano ustawienia profilu.");
    } catch (x) {
      setErr(applyServerErrors(form, x));
    }
  });
  return (
    <Section title="Profil" id="profil">
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Input
            label="Imię lub pseudonim"
            autoComplete="nickname"
            error={e.nazwa_wyswietlana?.message}
            {...form.register("nazwa_wyswietlana")}
          />
          <Input
            label="E-mail"
            value={user.email}
            readOnly
            disabled
            hint="Adresu e-mail nie można zmienić w aplikacji."
          />
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <Select
            label="Cel tygodniowy"
            error={e.cel_tygodniowy?.message}
            {...form.register("cel_tygodniowy", { valueAsNumber: true })}
          >
            {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "trening" : n < 5 ? "treningi" : "treningów"} / tydz.
              </option>
            ))}
          </Select>
          <Select
            label="Domyślna przerwa"
            hint="gdy plan jej nie określa"
            error={e.przerwa_domyslna_s?.message}
            {...form.register("przerwa_domyslna_s", { valueAsNumber: true })}
          >
            {[...new Set([...REST_OPTIONS, user.przerwa_domyslna_s])]
              .sort((a, b) => a - b)
              .map((s) => (
                <option key={s} value={s}>
                  {s === 0
                    ? "bez minutnika"
                    : s < 60
                      ? `${s} s`
                      : s % 60
                        ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`
                        : `${s / 60} min`}
                </option>
              ))}
          </Select>
          <Select
            label="Strefa czasowa"
            hint="wpływa na kalendarz i tygodnie planu"
            error={e.strefa_czasowa?.message}
            {...form.register("strefa_czasowa")}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>
            Zapisz profil
          </Button>
          <span className="text-muted text-[13px]">
            Rola: {ROLA_LABEL[user.rola] ?? user.rola} · konto od{" "}
            {formatFullDateTime(user.utworzono, user.strefa_czasowa).split(" · ")[0].toLowerCase()}
          </span>
        </div>
        {err && (
          <Banner tone="red" icon="alert">
            {err}
          </Banner>
        )}
      </form>
    </Section>
  );
}

function PasswordCard() {
  const toast = useToast();
  const form = useZodForm(changePasswordSchema, { defaultValues: { obecne: "", haslo: "", haslo2: "" } });
  const [err, setErr] = useState<string | null>(null);
  const e = form.formState.errors;
  const submit = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      await api.post("/api/profile/password", v);
      form.reset();
      toast("Hasło zostało zmienione. Wylogowaliśmy pozostałe urządzenia.");
    } catch (x) {
      setErr(applyServerErrors(form, x));
    }
  });
  return (
    <Section title="Hasło" desc="Po zmianie hasła wszystkie inne urządzenia zostaną wylogowane." id="haslo">
      <form onSubmit={submit} noValidate className="grid gap-4">
        <input
          type="text"
          autoComplete="username"
          className="hidden"
          readOnly
          value=""
          aria-hidden="true"
          tabIndex={-1}
        />
        <div className="grid sm:grid-cols-3 gap-4">
          <Input
            label="Obecne hasło"
            type="password"
            autoComplete="current-password"
            error={e.obecne?.message}
            {...form.register("obecne")}
          />
          <Input
            label="Nowe hasło"
            type="password"
            autoComplete="new-password"
            hint="min. 8 znaków"
            error={e.haslo?.message}
            {...form.register("haslo")}
          />
          <Input
            label="Powtórz nowe hasło"
            type="password"
            autoComplete="new-password"
            error={e.haslo2?.message}
            {...form.register("haslo2")}
          />
        </div>
        {err && (
          <Banner tone="red" icon="alert">
            {err}
          </Banner>
        )}
        <div>
          <Button type="submit" variant="secondary" loading={form.formState.isSubmitting}>
            Zmień hasło
          </Button>
        </div>
      </form>
    </Section>
  );
}

function AppCard() {
  const user = useUser();
  const db = useLocalDb();
  const pkg = usePackage(db);
  const online = useOnline();
  const toast = useToast();
  const install = useInstallState();
  const pending = useLiveQuery(() => db.outbox.count(), [db]) ?? 0;
  const [busy, setBusy] = useState<string | null>(null);
  const [iosHelp, setIosHelp] = useState(false);

  const refresh = async () => {
    setBusy("pkg");
    try {
      await syncNow();
      const p = await refreshPackage(user.id);
      toast(
        p ? "Pobrano aktualne dane do pracy offline." : "Nie udało się pobrać danych – sprawdź połączenie.",
        p ? "ok" : "error",
      );
    } finally {
      setBusy(null);
    }
  };
  const clearDevice = async () => {
    if (pending > 0) return;
    if (!confirm("Usunąć dane SERIA z tego urządzenia i wylogować? Dane na koncie pozostaną nienaruszone."))
      return;
    setBusy("clear");
    try {
      await api.post("/api/auth/logout").catch(() => undefined);
      await deleteUserDb(user.id);
      clearLastUser();
      window.location.href = "/logowanie";
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="Aplikacja i tryb offline"
      desc="SERIA działa bez internetu: plan, baza ćwiczeń i trwający trening są zapisane na tym urządzeniu, a zmiany wysyłamy po odzyskaniu połączenia."
      id="aplikacja"
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-raised p-4">
          <div>
            <p className="font-semibold">Instalacja na ekranie głównym</p>
            <p className="text-muted text-[13px] mt-0.5">
              {install === "installed"
                ? "Aplikacja jest zainstalowana na tym urządzeniu."
                : install === "available"
                  ? "Zainstaluj SERIA jak zwykłą aplikację – uruchomisz ją jednym dotknięciem, także offline."
                  : install === "ios"
                    ? "Na iPhonie i iPadzie dodaj SERIA do ekranu początkowego z menu Udostępnij w Safari."
                    : "Ta przeglądarka nie zgłasza możliwości instalacji. Użyj menu przeglądarki („Zainstaluj aplikację” / „Dodaj do ekranu głównego”)."}
            </p>
          </div>
          {install === "installed" ? (
            <Chip tone="lime">Zainstalowano</Chip>
          ) : install === "available" ? (
            <Button icon="install" onClick={() => void promptInstall()}>
              Zainstaluj
            </Button>
          ) : install === "ios" ? (
            <Button variant="secondary" icon="share" onClick={() => setIosHelp(true)}>
              Jak dodać?
            </Button>
          ) : null}
        </div>

        <dl className="grid sm:grid-cols-3 gap-3">
          <div className="rounded-[14px] border border-line p-4">
            <dt className="text-muted text-[13px]">Połączenie</dt>
            <dd className="font-semibold mt-1">{online ? "Online" : "Offline"}</dd>
          </div>
          <div className="rounded-[14px] border border-line p-4">
            <dt className="text-muted text-[13px]">Dane offline z</dt>
            <dd className="font-semibold mt-1">
              {pkg
                ? `${formatDate(pkg.wygenerowano, user.strefa_czasowa)}, ${formatTime(pkg.wygenerowano, user.strefa_czasowa)}`
                : pkg === null
                  ? "brak"
                  : "…"}
            </dd>
          </div>
          <div className="rounded-[14px] border border-line p-4">
            <dt className="text-muted text-[13px]">Niewysłane zmiany</dt>
            <dd className="font-semibold mt-1">{pending}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            icon="refresh"
            loading={busy === "pkg"}
            disabled={!online}
            onClick={refresh}
          >
            Odśwież dane offline
          </Button>
          <Button
            variant="outline"
            icon="trash"
            loading={busy === "clear"}
            disabled={pending > 0}
            onClick={clearDevice}
          >
            Wyczyść dane z tego urządzenia
          </Button>
        </div>
        {pending > 0 && (
          <p className="text-orange text-[13px]">
            Najpierw wyślij {pending} niewysłanych zmian – dopiero wtedy można bezpiecznie wyczyścić
            urządzenie.
          </p>
        )}
      </div>

      <Modal
        open={iosHelp}
        onClose={() => setIosHelp(false)}
        title="Dodaj SERIA do ekranu początkowego"
        size="sm"
        sheet
      >
        <ol className="list-decimal pl-5 space-y-2 text-[15px]">
          <li>Otwórz tę stronę w Safari.</li>
          <li>Stuknij ikonę „Udostępnij” (kwadrat ze strzałką) na pasku.</li>
          <li>Wybierz „Do ekranu początkowego”, a potem „Dodaj”.</li>
        </ol>
        <p className="text-muted text-[13px] mt-3">
          Po instalacji uruchamiaj SERIA z ikony – działa wtedy na pełnym ekranie i bez internetu.
        </p>
      </Modal>
    </Section>
  );
}

function DataCard() {
  const toast = useToast();
  const user = useUser();
  const [busy, setBusy] = useState<string | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [haslo, setHaslo] = useState("");
  const [potw, setPotw] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);

  const dl = async (path: string, name: string, key: string) => {
    setBusy(key);
    try {
      await downloadFile(path, name);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    setDelErr(null);
    setBusy("del");
    try {
      await api.del("/api/profile", { haslo, potwierdzenie: potw });
      await deleteUserDb(user.id).catch(() => undefined);
      clearLastUser();
      window.location.href = "/logowanie?konto=usuniete";
    } catch (e) {
      setDelErr(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title="Twoje dane" desc="Pobierz kopię danych albo trwale usuń konto." id="dane">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          icon="download"
          loading={busy === "json"}
          onClick={() => dl("/api/profile/export", "seria-moje-dane.json", "json")}
        >
          Eksport wszystkich danych (JSON)
        </Button>
        <Button
          variant="secondary"
          icon="download"
          loading={busy === "csv"}
          onClick={() => dl("/api/history/export?status=wszystkie", "seria-treningi.csv", "csv")}
        >
          Historia treningów (CSV)
        </Button>
        <Button variant="ghost" icon="logout" onClick={() => requestLogout()}>
          Wyloguj
        </Button>
      </div>
      <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-red">Usuń konto</p>
          <p className="text-muted text-[13px] mt-0.5">
            Usuniemy profil, plany, treningi, rekordy i pomiary. Tej operacji nie można cofnąć.
          </p>
        </div>
        <Button variant="danger" icon="trash" onClick={() => setDelOpen(true)}>
          Usuń konto
        </Button>
      </div>
      <Modal
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Usunąć konto na zawsze?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDelOpen(false)}>
              Anuluj
            </Button>
            <Button
              variant="danger"
              loading={busy === "del"}
              disabled={!haslo || potw !== "USUŃ"}
              onClick={remove}
            >
              Usuń konto
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <p className="text-[14px]">
            Wszystkie Twoje dane zostaną trwale usunięte z serwera i z tego urządzenia. Jeśli chcesz zachować
            historię, najpierw pobierz eksport.
          </p>
          <Input
            label="Hasło"
            type="password"
            autoComplete="current-password"
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
          />
          <Input
            label="Wpisz USUŃ, aby potwierdzić"
            value={potw}
            autoComplete="off"
            onChange={(e) => setPotw(e.target.value)}
          />
          {delErr && (
            <Banner tone="red" icon="alert">
              {delErr}
            </Banner>
          )}
        </div>
      </Modal>
    </Section>
  );
}
