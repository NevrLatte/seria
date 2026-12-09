"use client";

import { useState } from "react";
import { useUser } from "@/components/providers/session";
import { Banner, Button, ConfirmDialog } from "@/components/ui";
import { formatFullDateTime, formatLoad } from "@/lib/format";
import type { OutboxEntry, SeriaDB } from "@/lib/offline/db";
import { refreshPackage } from "@/lib/offline/sync";
import {
  acceptServerSet,
  discardLocalWorkout,
  dropEntry,
  keepLocalSet,
  retryEntry,
  shelveWorkout,
} from "./store";

type ServerSet = {
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  wykonano: string | null;
};

function setText(s: Partial<ServerSet> | undefined) {
  if (!s) return "—";
  const parts = [];
  if (s.ciezar_kg !== undefined && s.ciezar_kg !== null) parts.push(formatLoad(s.ciezar_kg, "calkowity"));
  if (s.powtorzenia) parts.push(`${s.powtorzenia} powt.`);
  if (s.czas_s) parts.push(`${s.czas_s} s`);
  if (s.wykonano !== undefined) parts.push(s.wykonano ? "wykonana" : "niewykonana");
  return parts.join(" · ") || "—";
}

/** Panel decyzji użytkownika przy konfliktach synchronizacji – nic nie znika po cichu. */
export function ConflictPanel({ db, entries }: { db: SeriaDB; entries: OutboxEntry[] }) {
  const user = useUser();
  const [discard, setDiscard] = useState<string | null>(null);
  if (entries.length === 0) return null;
  const e = entries[0];
  const code = e.blad?.code ?? "blad";
  const details = e.blad?.details as Record<string, unknown> | undefined;
  let body: React.ReactNode;
  let actions: React.ReactNode;

  if (code === "aktywny_trening_istnieje") {
    body = (
      <>
        <p className="font-semibold">Na koncie trwa już inny trening</p>
        <p className="mt-1 opacity-90">
          {details?.tytul ? `„${String(details.tytul)}”` : "Inny trening"}
          {details?.rozpoczeto
            ? `, rozpoczęty ${formatFullDateTime(String(details.rozpoczeto), user.strefa_czasowa)}`
            : ""}{" "}
          – prawdopodobnie na innym urządzeniu. Trening z tego urządzenia nie może zostać wysłany, dopóki
          tamten trwa.
        </p>
      </>
    );
    actions = (
      <>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            await shelveWorkout(db, e.workout_id);
            await refreshPackage(user.id);
          }}
        >
          Odłóż ten i otwórz tamten
        </Button>
        <Button size="sm" variant="danger" onClick={() => setDiscard(e.workout_id)}>
          Usuń trening z tego urządzenia
        </Button>
      </>
    );
  } else if (code === "konflikt_serii") {
    const local = e.dane as Partial<ServerSet>;
    body = (
      <>
        <p className="font-semibold">Seria została zmieniona na innym urządzeniu</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="opacity-75">Ta zmiana:</dt>
          <dd>{setText(local)}</dd>
          <dt className="opacity-75">Na serwerze:</dt>
          <dd>{setText(details?.serwer as ServerSet | undefined)}</dd>
        </dl>
      </>
    );
    actions = (
      <>
        <Button size="sm" variant="secondary" onClick={() => keepLocalSet(db, e)}>
          Zachowaj moją
        </Button>
        <Button size="sm" variant="secondary" onClick={() => acceptServerSet(db, e)}>
          Użyj wersji z serwera
        </Button>
      </>
    );
  } else if (code === "trening_zakonczony") {
    body = (
      <>
        <p className="font-semibold">Ten trening zakończono gdzie indziej</p>
        <p className="mt-1 opacity-90">
          Trening został już zakończony lub przerwany (np. na innym urządzeniu), więc zmiany z tego urządzenia
          nie mogą zostać do niego dopisane.
        </p>
      </>
    );
    actions = (
      <Button
        size="sm"
        variant="secondary"
        onClick={async () => {
          await discardLocalWorkout(db, e.workout_id);
          await refreshPackage(user.id);
        }}
      >
        Odrzuć niewysłane zmiany i pobierz stan z serwera
      </Button>
    );
  } else {
    body = (
      <>
        <p className="font-semibold">Serwer odrzucił zmianę</p>
        <p className="mt-1 opacity-90">{e.blad?.message ?? "Nieznany błąd"}</p>
      </>
    );
    actions = (
      <>
        <Button size="sm" variant="secondary" onClick={() => retryEntry(db, e.seq!)}>
          Spróbuj ponownie
        </Button>
        <Button size="sm" variant="secondary" onClick={() => dropEntry(db, e.seq!)}>
          Pomiń tę zmianę
        </Button>
      </>
    );
  }

  return (
    <div className="mb-5" role="alert">
      <Banner tone="orange" icon="alert">
        <div className="text-ink">{body}</div>
        <div className="flex flex-wrap gap-2 mt-3">{actions}</div>
        {entries.length > 1 && (
          <p className="mt-2 text-[13px] opacity-80">
            Kolejne zmiany czekają w kolejce: {entries.length - 1}.
          </p>
        )}
      </Banner>
      <ConfirmDialog
        open={!!discard}
        title="Usunąć trening z urządzenia?"
        danger
        confirmLabel="Usuń"
        onCancel={() => setDiscard(null)}
        onConfirm={async () => {
          if (discard) await discardLocalWorkout(db, discard);
          setDiscard(null);
          await refreshPackage(user.id);
        }}
      >
        Niewysłane serie z tego urządzenia zostaną bezpowrotnie usunięte. Jeśli chcesz je zachować, wybierz
        „Odłóż”.
      </ConfirmDialog>
    </div>
  );
}
