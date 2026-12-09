"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Banner, Button, ButtonLink, Input, Modal, Select, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { parseDecimal, parseMmSs } from "@/lib/format";
import type { ExerciseDTO, PlanDTO } from "@/lib/types";
import { useMyPlans } from "./queries";

export function AddToPlanDialog({
  open,
  onClose,
  exercise,
}: {
  open: boolean;
  onClose: () => void;
  exercise: ExerciseDTO;
}) {
  const plans = useMyPlans();
  const qc = useQueryClient();
  const toast = useToast();
  const editable = (plans.data?.items ?? []).filter((p) => p.stan !== "zarchiwizowany");
  const [planId, setPlanId] = useState("");
  const [dayId, setDayId] = useState("");
  const [serie, setSerie] = useState("3");
  const [powt, setPowt] = useState("10");
  const [kg, setKg] = useState("");
  const [czas, setCzas] = useState("30");
  const [przerwa, setPrzerwa] = useState("1:30");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!planId && editable[0]) setPlanId(editable[0].id);
  }, [editable, planId]);
  const plan = useQuery({
    queryKey: ["plan", planId],
    enabled: open && !!planId,
    queryFn: ({ signal }) => api.get<{ plan: PlanDTO }>(`/api/plans/${planId}`, signal),
  });
  const days = useMemo(() => plan.data?.plan.dni ?? [], [plan.data]);
  useEffect(() => {
    if (days.length && !days.some((d) => d.id === dayId)) setDayId(days[0].id);
  }, [days, dayId]);

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      await api.post("/api/plans/add-exercise", {
        plan_id: planId,
        dzien_id: dayId,
        cwiczenie_id: exercise.id,
        docelowe_serie: Number(serie),
        docelowe_powtorzenia: exercise.typ_pomiaru === "czas" ? null : Number(powt),
        docelowy_ciezar_kg:
          exercise.typ_pomiaru === "ciezar_powtorzenia"
            ? parseDecimal(kg) === null
              ? null
              : parseDecimal(kg)! * (exercise.tryb_obciazenia === "para" ? 2 : 1)
            : null,
        docelowy_czas_s: exercise.typ_pomiaru === "czas" ? parseMmSs(czas) : null,
        przerwa_s: parseMmSs(przerwa) ?? 90,
      });
      toast(`Dodano „${exercise.nazwa}” do planu`);
      void qc.invalidateQueries({ queryKey: ["plan", planId] });
      void qc.invalidateQueries({ queryKey: ["plans"] });
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Dodaj do planu"
      footer={
        editable.length > 0 && (
          <>
            <Button variant="secondary" onClick={onClose}>
              Anuluj
            </Button>
            <Button loading={busy} disabled={!dayId} onClick={submit}>
              Dodaj
            </Button>
          </>
        )
      }
    >
      <p className="text-muted text-[14px] mb-4">{exercise.nazwa}</p>
      {plans.isSuccess && editable.length === 0 ? (
        <div className="space-y-4">
          <p>Nie masz jeszcze własnego planu. Skopiuj gotowy plan albo utwórz nowy.</p>
          <div className="flex gap-2.5">
            <ButtonLink href="/gotowe-plany" variant="secondary">
              Gotowe plany
            </ButtonLink>
            <ButtonLink href="/moje-plany/nowy">Nowy plan</ButtonLink>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {err && (
            <Banner tone="red" icon="alert">
              {err}
            </Banner>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {editable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nazwa}
                </option>
              ))}
            </Select>
            <Select
              label="Dzień"
              value={dayId}
              onChange={(e) => setDayId(e.target.value)}
              disabled={!days.length}
            >
              {days.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nazwa}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Serie"
              inputMode="numeric"
              value={serie}
              onChange={(e) => setSerie(e.target.value)}
            />
            {exercise.typ_pomiaru === "czas" ? (
              <Input label="Czas (m:ss)" value={czas} onChange={(e) => setCzas(e.target.value)} />
            ) : (
              <Input
                label="Powtórzenia"
                inputMode="numeric"
                value={powt}
                onChange={(e) => setPowt(e.target.value)}
              />
            )}
            {exercise.typ_pomiaru === "ciezar_powtorzenia" && (
              <Input
                label={exercise.tryb_obciazenia === "para" ? "kg (1 hantla)" : "Ciężar kg"}
                inputMode="decimal"
                placeholder="opcjonalnie"
                value={kg}
                onChange={(e) => setKg(e.target.value)}
              />
            )}
            <Input label="Przerwa (m:ss)" value={przerwa} onChange={(e) => setPrzerwa(e.target.value)} />
          </div>
          {plan.data?.plan && plans.data?.items.find((p) => p.id === planId)?.stan === "aktywny" && (
            <p className="text-muted text-[13px]">
              Plan jest aktywny – zmiana obowiązuje od następnego treningu. Historia nie zmieni się.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
