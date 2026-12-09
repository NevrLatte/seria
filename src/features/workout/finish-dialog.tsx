"use client";

/** Okno zakończenia treningu: zapis tylko wykonanych serii, przerwanie albo odrzucenie pustego treningu. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner, Button, ConfirmDialog, Modal, useToast } from "@/components/ui";
import { formatVolume, plural } from "@/lib/format";
import type { LocalWorkout, SeriaDB } from "@/lib/offline/db";
import type { WorkoutStats } from "./header";
import { abandonWorkout, doneSetsCount, finishWorkout } from "./store";

export function FinishDialog({
  open,
  onClose,
  db,
  w,
  stats,
}: {
  open: boolean;
  onClose: () => void;
  db: SeriaDB;
  w: LocalWorkout;
  stats: WorkoutStats;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const done = doneSetsCount(w);
  const undone = w.cwiczenia.reduce((a, c) => a + c.serie.filter((s) => !s.wykonano).length, 0);
  const finish = async () => {
    setBusy(true);
    try {
      await finishWorkout(db, w.id);
      router.push(`/trening/podsumowanie?id=${w.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nie udało się zakończyć", "error");
      setBusy(false);
    }
  };
  const abandon = async () => {
    setBusy(true);
    try {
      await abandonWorkout(db, w.id);
      toast(done ? "Trening przerwany – wykonane serie zapisane w historii" : "Trening odrzucony", "info");
      router.push(done ? `/trening/podsumowanie?id=${w.id}` : "/pulpit");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nie udało się przerwać", "error");
      setBusy(false);
    }
  };
  return (
    <>
      <Modal open={open && !confirmAbandon} onClose={onClose} title="Zakończyć trening?" size="sm">
        <dl className="grid grid-cols-3 gap-3 text-center mb-5">
          <div className="rounded-[12px] bg-raised py-3">
            <dt className="text-muted text-[12px]">Serie</dt>
            <dd className="num text-[24px]">
              {stats.done}/{stats.total}
            </dd>
          </div>
          <div className="rounded-[12px] bg-raised py-3 col-span-2">
            <dt className="text-muted text-[12px]">Objętość</dt>
            <dd className="num text-[24px]">{formatVolume(stats.volume)}</dd>
          </div>
        </dl>
        {done === 0 ? (
          <Banner tone="orange" icon="info">
            Nie masz żadnej wykonanej serii. Zaznacz serie albo odrzuć trening.
          </Banner>
        ) : (
          undone > 0 && (
            <p className="text-muted text-[14px]">
              {undone}{" "}
              {plural(
                undone,
                "niezaznaczona seria zostanie pominięta",
                "niezaznaczone serie zostaną pominięte",
                "niezaznaczonych serii zostanie pominiętych",
              )}{" "}
              – w historii zapiszemy tylko wykonane.
            </p>
          )
        )}
        <div className="flex flex-col gap-2.5 mt-5">
          <Button size="lg" block disabled={done === 0} loading={busy} onClick={finish} icon="check">
            Zakończ i zapisz
          </Button>
          <Button variant="secondary" block onClick={onClose}>
            Wróć do treningu
          </Button>
          <Button variant="ghost" block className="text-red" onClick={() => setConfirmAbandon(true)}>
            {done ? "Przerwij trening" : "Odrzuć trening"}
          </Button>
        </div>
      </Modal>
      <ConfirmDialog
        open={open && confirmAbandon}
        title={done ? "Przerwać trening?" : "Odrzucić trening?"}
        danger
        loading={busy}
        confirmLabel={done ? "Przerwij" : "Odrzuć"}
        onCancel={() => setConfirmAbandon(false)}
        onConfirm={abandon}
      >
        {done
          ? "Trening trafi do historii jako przerwany (z wykonanymi seriami). Nie zaliczy dnia planu i nie podniesie ciężarów."
          : "Trening nie ma wykonanych serii – zostanie usunięty bez śladu w historii."}
      </ConfirmDialog>
    </>
  );
}
