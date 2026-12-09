"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ConfirmDialog, IconButton, useToast } from "@/components/ui";
import { ApiClientError, api, downloadFile, errorMessage } from "@/lib/api";
import { refreshPackage } from "@/lib/offline/sync";
import { useUser } from "@/components/providers/session";
import type { MyPlan, PlanDTO } from "@/lib/types";

function useInvalidate() {
  const qc = useQueryClient();
  const user = useUser();
  return () => {
    void qc.invalidateQueries({ queryKey: ["plans"] });
    void qc.invalidateQueries({ queryKey: ["plan"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
    void refreshPackage(user.id);
  };
}

/** Aktywacja / zakończenie realizacji planu z potwierdzeniem zastąpienia aktywnego planu. */
export function ActivationButton({
  plan,
  size = "md",
  block,
}: {
  plan: Pick<MyPlan, "id" | "nazwa" | "stan" | "realizacja_id" | "status">;
  size?: "sm" | "md" | "lg";
  block?: boolean;
}) {
  const toast = useToast();
  const inval = useInvalidate();
  const [busy, setBusy] = useState(false);
  const [replace, setReplace] = useState<string | null>(null);
  const [endOpen, setEndOpen] = useState(false);
  const activate = async (zastap: boolean) => {
    setBusy(true);
    try {
      await api.post(`/api/plans/${plan.id}/activate`, { zastap });
      toast(`Plan „${plan.nazwa}” aktywny – zaczynasz od tygodnia 1`);
      setReplace(null);
      inval();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "aktywna_realizacja" && !zastap)
        setReplace((e.details as { plan?: string } | undefined)?.plan ?? "inny plan");
      else toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const end = async () => {
    setBusy(true);
    try {
      await api.post(`/api/realizations/${plan.realizacja_id}/end`, {});
      toast("Realizacja planu zakończona");
      setEndOpen(false);
      inval();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  if (plan.stan === "zarchiwizowany") return null;
  return (
    <>
      {plan.stan === "aktywny" ? (
        <Button variant="secondary" size={size} block={block} loading={busy} onClick={() => setEndOpen(true)}>
          Zakończ realizację
        </Button>
      ) : (
        <Button
          size={size}
          block={block}
          icon="play"
          loading={busy}
          disabled={plan.status === "szkic"}
          title={plan.status === "szkic" ? "Zapisz plan jako gotowy, aby go aktywować" : undefined}
          onClick={() => activate(false)}
        >
          {plan.stan === "ukonczony" ? "Zacznij od nowa" : "Aktywuj plan"}
        </Button>
      )}
      <ConfirmDialog
        open={!!replace}
        title="Zmienić aktywny plan?"
        confirmLabel="Zakończ i aktywuj"
        loading={busy}
        onCancel={() => setReplace(null)}
        onConfirm={() => activate(true)}
      >
        Masz aktywny plan „{replace}”. Jego realizacja zostanie zakończona (historia treningów zostaje), a „
        {plan.nazwa}” zacznie się od tygodnia 1.
      </ConfirmDialog>
      <ConfirmDialog
        open={endOpen}
        title="Zakończyć realizację?"
        confirmLabel="Zakończ"
        danger
        loading={busy}
        onCancel={() => setEndOpen(false)}
        onConfirm={end}
      >
        Plan przestanie być aktywny, a pulpit nie będzie podpowiadał kolejnego dnia. Historia treningów i
        postępy zostają.
      </ConfirmDialog>
    </>
  );
}

/** Ikony: kopiuj / eksport JSON / archiwizuj-usuń. */
export function PlanIconActions({
  plan,
  onDeleted,
}: {
  plan: Pick<PlanDTO, "id" | "nazwa" | "status">;
  onDeleted?: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const inval = useInvalidate();
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = async () => {
    try {
      const r = await api.post<{ plan: PlanDTO }>(`/api/plans/${plan.id}/copy`, {});
      toast(`Utworzono kopię „${r.plan.nazwa}”`);
      inval();
      router.push(`/moje-plany?plan=${r.plan.id}`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };
  const archived = plan.status === "zarchiwizowany";
  const remove = async () => {
    setBusy(true);
    try {
      if (archived) {
        await api.post(`/api/plans/${plan.id}/archive`, { zarchiwizowany: false });
        toast("Plan przywrócony");
      } else {
        const r = await api.del<{ zarchiwizowano: boolean }>(`/api/plans/${plan.id}`);
        toast(r.zarchiwizowano ? "Plan ma historię treningów – został zarchiwizowany" : "Plan usunięty");
        onDeleted?.();
      }
      setDel(false);
      inval();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <IconButton icon="copy" label="Kopiuj plan" onClick={copy} />
      <IconButton
        icon="upload"
        label="Eksportuj plan (JSON)"
        onClick={() =>
          downloadFile(`/api/plans/${plan.id}/export`, "plan.json").catch((e) =>
            toast(errorMessage(e), "error"),
          )
        }
      />
      <IconButton
        icon={archived ? "refresh" : "trash"}
        label={archived ? "Przywróć plan" : "Usuń plan"}
        onClick={() => (archived ? remove() : setDel(true))}
      />
      <ConfirmDialog
        open={del}
        title="Usunąć plan?"
        danger
        confirmLabel="Usuń"
        loading={busy}
        onCancel={() => setDel(false)}
        onConfirm={remove}
      >
        „{plan.nazwa}” zostanie usunięty. Jeśli plan ma historię treningów, zostanie tylko zarchiwizowany –
        historia i rekordy pozostają.
      </ConfirmDialog>
    </>
  );
}
