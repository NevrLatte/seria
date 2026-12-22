"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useUser } from "@/components/providers/session";
import {
  Banner,
  Button,
  Chip,
  ConfirmDialog,
  ErrorState,
  Icon,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors, useZodForm } from "@/lib/form";
import { formatDate, formatDayMonth, ROLA_LABEL, STATUS_KONTA_LABEL } from "@/lib/format";
import type { AdminUsers } from "@/lib/types";
import { adminUserSchema, adminUserUpdateSchema } from "@/lib/validation";
import { AdminTable } from "./shared";

type U = AdminUsers["items"][number];

export const statusTone = (s: string) =>
  (s === "aktywne" ? "lime" : s === "zablokowane" ? "red" : "orange") as "lime" | "red" | "orange";

export function UsersTab({ onChanged }: { onChanged: () => void }) {
  const me = useUser();
  const qc = useQueryClient();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [rola, setRola] = useState("");
  const [status, setStatus] = useState("");
  const [strona, setStrona] = useState(1);
  const [editing, setEditing] = useState<U | null>(null);
  const [creating, setCreating] = useState(false);
  const [more, setMore] = useState<U | null>(null);
  const [confirm, setConfirm] = useState<{ u: U; kind: "blokada" | "reset" } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(q);
      setStrona(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams();
  if (debounced.trim()) qs.set("q", debounced.trim());
  if (rola) qs.set("rola", rola);
  if (status) qs.set("status", status);
  if (strona > 1) qs.set("strona", String(strona));
  const list = useQuery({
    queryKey: ["admin", "users", debounced, rola, status, strona],
    queryFn: ({ signal }) => api.get<AdminUsers>(`/api/admin/users?${qs.toString()}`, signal),
    placeholderData: keepPreviousData,
  });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["admin"] });
    onChanged();
  };

  const setUserStatus = async (u: U, s: "aktywne" | "zablokowane") => {
    setBusy(true);
    try {
      await api.patch(`/api/admin/users/${u.id}`, { status: s });
      toast(
        s === "zablokowane"
          ? `Zablokowano konto ${u.nazwa_wyswietlana}. Sesje zostały zakończone.`
          : `Odblokowano konto ${u.nazwa_wyswietlana}.`,
      );
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
      setConfirm(null);
      setMore(null);
    }
  };
  const forceReset = async (u: U) => {
    setBusy(true);
    try {
      await api.post(`/api/admin/users/${u.id}/force-reset`);
      toast(
        `Hasło ${u.nazwa_wyswietlana} unieważnione. Użytkownik ustawi nowe przez „Nie pamiętasz hasła?”.`,
      );
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
      setConfirm(null);
      setMore(null);
    }
  };

  const d = list.data;
  const from = d ? (d.strona - 1) * d.rozmiar + 1 : 0;
  const to = d ? Math.min(d.total, d.strona * d.rozmiar) : 0;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.rozmiar)) : 1;

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_170px_170px_auto] items-end">
        <label className="relative block">
          <span className="sr-only">Szukaj użytkownika</span>
          <Icon
            name="search"
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Szukaj po imieniu lub e-mailu"
            className="field pl-10"
          />
        </label>
        <Select
          aria-label="Rola"
          value={rola}
          onChange={(e) => {
            setRola(e.target.value);
            setStrona(1);
          }}
        >
          <option value="">Wszystkie role</option>
          <option value="uzytkownik">Użytkownik</option>
          <option value="admin">Administrator</option>
        </Select>
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setStrona(1);
          }}
        >
          <option value="">Każdy status</option>
          {Object.entries(STATUS_KONTA_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Button icon="plus" onClick={() => setCreating(true)}>
          Dodaj konto
        </Button>
      </div>

      {list.isError && !d ? (
        <div className="mt-4">
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        </div>
      ) : !d ? (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : d.items.length === 0 ? (
        <p className="text-muted text-[14px] py-8 text-center">Brak kont spełniających kryteria.</p>
      ) : (
        <div className="overflow-x-auto mt-4 -mx-1">
          <AdminTable
            className="min-w-[820px]"
            columns={["Użytkownik", "Rola", "Status", "Rejestracja", "Ostatni trening", "Akcje"]}
          >
            {d.items.map((u) => (
              <tr key={u.id} className="[&>td]:px-3 [&>td]:py-3">
                <td>
                  <span className="block font-semibold">
                    {u.nazwa_wyswietlana}
                    {u.id === me.id && <span className="text-muted font-normal"> (Ty)</span>}
                  </span>
                  <span className="block text-muted text-[13px]">{u.email}</span>
                </td>
                <td>
                  <Chip tone={u.rola === "admin" ? "orange" : "neutral"}>{ROLA_LABEL[u.rola]}</Chip>
                </td>
                <td>
                  <Chip tone={statusTone(u.status)}>{STATUS_KONTA_LABEL[u.status]}</Chip>
                </td>
                <td className="text-muted whitespace-nowrap">{formatDate(u.utworzono, me.strefa_czasowa)}</td>
                <td className="text-muted whitespace-nowrap">
                  {u.ostatni_trening ? formatDayMonth(u.ostatni_trening, me.strefa_czasowa) : "—"}
                </td>
                <td>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(u)}>
                      Edytuj
                    </Button>
                    {u.status === "zablokowane" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy && more?.id === u.id}
                        onClick={() => setUserStatus(u, "aktywne")}
                      >
                        Odblokuj
                      </Button>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setMore(u)} aria-haspopup="dialog">
                        Więcej
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </div>
      )}

      {d && d.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <span className="text-muted text-[14px]">
            Wyniki {from}–{to} z {d.total}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon="chevron-left"
              disabled={strona <= 1}
              onClick={() => setStrona((s) => s - 1)}
            >
              Poprzednia
            </Button>
            <Button
              variant="secondary"
              size="sm"
              iconRight="chevron-right"
              disabled={strona >= pages}
              onClick={() => setStrona((s) => s + 1)}
            >
              Następna
            </Button>
          </div>
        </div>
      )}

      <UserFormDialog open={creating} onClose={() => setCreating(false)} onSaved={refresh} />
      <UserFormDialog open={!!editing} user={editing} onClose={() => setEditing(null)} onSaved={refresh} />

      <Modal
        open={!!more}
        onClose={() => setMore(null)}
        title={more?.nazwa_wyswietlana ?? ""}
        size="sm"
        sheet
      >
        {more && (
          <div className="grid gap-2">
            <p className="text-muted text-[14px] mb-2">
              {more.email} · ostatnie logowanie:{" "}
              {more.ostatnie_logowanie ? formatDate(more.ostatnie_logowanie, me.strefa_czasowa) : "nigdy"}
            </p>
            <Button
              variant="secondary"
              block
              icon="shield"
              onClick={() => setConfirm({ u: more, kind: "reset" })}
            >
              Wymuś zmianę hasła
            </Button>
            <Button
              variant="danger"
              block
              icon="x"
              disabled={more.id === me.id}
              onClick={() => setConfirm({ u: more, kind: "blokada" })}
            >
              Zablokuj konto
            </Button>
            {more.id === me.id && (
              <p className="text-muted text-[12px]">Nie możesz zablokować własnego konta.</p>
            )}
            <p className="text-faint text-[12px] mt-2">
              Administrator nie ma wglądu w notatki, pomiary ciała ani szczegóły treningów użytkowników.
            </p>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === "blokada" ? "Zablokować konto?" : "Wymusić zmianę hasła?"}
        confirmLabel={confirm?.kind === "blokada" ? "Zablokuj" : "Unieważnij hasło"}
        danger
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() =>
          confirm &&
          (confirm.kind === "blokada" ? setUserStatus(confirm.u, "zablokowane") : forceReset(confirm.u))
        }
      >
        {confirm?.kind === "blokada"
          ? `${confirm.u.nazwa_wyswietlana} zostanie natychmiast wylogowany(-a) ze wszystkich urządzeń i nie zaloguje się, dopóki nie odblokujesz konta. Dane pozostaną nienaruszone.`
          : `Obecne hasło ${confirm?.u.nazwa_wyswietlana} przestanie działać, a wszystkie sesje zostaną zakończone. Użytkownik ustawi nowe hasło przez „Nie pamiętasz hasła?”.`}
      </ConfirmDialog>
    </div>
  );
}

function UserFormDialog({
  open,
  user,
  onClose,
  onSaved,
}: {
  open: boolean;
  user?: U | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  return (
    <Modal open={open} onClose={onClose} title={user ? `Edytuj konto` : "Dodaj konto"} sheet>
      {open && <UserForm key={user?.id ?? "new"} user={user ?? null} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function UserForm({
  user,
  onClose,
  onSaved,
}: {
  user: U | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const me = useUser();
  const form = useZodForm(user ? adminUserUpdateSchema : adminUserSchema, {
    defaultValues: user
      ? {
          nazwa_wyswietlana: user.nazwa_wyswietlana,
          email: user.email,
          rola: user.rola,
          status: user.status,
          cel_tygodniowy: user.cel_tygodniowy,
        }
      : {
          nazwa_wyswietlana: "",
          email: "",
          rola: "uzytkownik",
          status: "aktywne",
          cel_tygodniowy: 3,
          haslo: "",
        },
  });
  const [err, setErr] = useState<string | null>(null);
  const e = form.formState.errors as Record<string, { message?: string } | undefined>;
  const submit = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      if (user) {
        const dirty = Object.fromEntries(
          Object.entries(v).filter(([k]) => (form.formState.dirtyFields as Record<string, boolean>)[k]),
        );
        if (Object.keys(dirty).length) await api.patch(`/api/admin/users/${user.id}`, dirty);
        toast("Zapisano zmiany konta.");
      } else {
        await api.post("/api/admin/users", v);
        toast("Utworzono konto.");
      }
      await onSaved();
      onClose();
    } catch (x) {
      setErr(applyServerErrors(form as never, x));
    }
  });
  const self = user?.id === me.id;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Input
        label="Imię lub pseudonim"
        error={e.nazwa_wyswietlana?.message}
        {...form.register("nazwa_wyswietlana")}
      />
      <Input
        label="E-mail"
        type="email"
        autoComplete="off"
        error={e.email?.message}
        {...form.register("email")}
      />
      <div className="grid sm:grid-cols-3 gap-4">
        <Select label="Rola" disabled={self} {...form.register("rola")}>
          <option value="uzytkownik">Użytkownik</option>
          <option value="admin">Administrator</option>
        </Select>
        <Select label="Status" disabled={self} {...form.register("status")}>
          {Object.entries(STATUS_KONTA_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select label="Cel tygodniowy" {...form.register("cel_tygodniowy", { valueAsNumber: true })}>
          {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </div>
      {self && (
        <p className="text-muted text-[12px]">
          Własnej roli i statusu nie zmienisz – poproś innego administratora.
        </p>
      )}
      {!user && (
        <Input
          label="Hasło początkowe"
          type="password"
          autoComplete="new-password"
          hint="min. 8 znaków – przekaż je użytkownikowi bezpiecznym kanałem"
          error={e.haslo?.message}
          {...form.register("haslo" as never)}
        />
      )}
      {err && (
        <Banner tone="red" icon="alert">
          {err}
        </Banner>
      )}
      <div className="flex gap-2 justify-end">
        <Button variant="ghost" onClick={onClose}>
          Anuluj
        </Button>
        <Button type="submit" loading={form.formState.isSubmitting}>
          {user ? "Zapisz" : "Utwórz konto"}
        </Button>
      </div>
    </form>
  );
}
