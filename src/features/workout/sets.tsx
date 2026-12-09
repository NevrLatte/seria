"use client";

/** Serie bieżącego ćwiczenia: tabela (desktop) i karty z krokowymi polami (telefon). */
import { IconButton, cx } from "@/components/ui";
import { CheckButton, NumField } from "./fields";
import { prevForSet, setLabel, type Ex, type Last, type SetRow } from "./exercise-utils";

export type SetPatch = Partial<Pick<SetRow, "ciezar_kg" | "powtorzenia" | "czas_s" | "rpe">>;

export interface SetActions {
  change: (setId: string, patch: SetPatch) => void;
  toggle: (set: SetRow) => void;
  remove: (setId: string) => void;
  openOptions: (setId: string) => void;
}

interface SetsProps {
  ex: Ex;
  last: Last;
  /** id serii, której nie udało się zaznaczyć (brak wymaganych wartości) */
  invalid: string | null;
  actions: SetActions;
}

/** Nagłówek kolumny ciężaru zależny od trybu obciążenia. */
function weightHeader(tryb: string, short: boolean) {
  if (tryb === "para") return short ? "kg/hantla" : "kg (1 hantla)";
  if (tryb === "masa_ciala") return "+ kg";
  return "kg";
}

/** Pola wartości serii (ciężar, powtórzenia albo czas) – wspólne dla tabeli i kart. */
function valueFields({
  ex,
  set,
  index,
  invalid,
  actions,
  stepper,
}: SetsProps & { set: SetRow; index: number; stepper?: boolean }) {
  const typ = ex.migawka.typ_pomiaru;
  const tryb = ex.migawka.tryb_obciazenia;
  const n = index + 1;
  const isInvalid = invalid === set.id;
  const weight = typ === "ciezar_powtorzenia" && (
    <NumField
      stepper={stepper}
      kind="kg"
      step={tryb === "para" ? 1 : 2.5} // para: krok 1 kg na hantlę (2 kg łącznie)
      label={`Ciężar, seria ${n}`}
      value={set.ciezar_kg}
      factor={tryb === "para" ? 2 : 1}
      max={1000}
      invalid={isInvalid && set.ciezar_kg === null}
      onCommit={(v) => actions.change(set.id, { ciezar_kg: v })}
    />
  );
  const amount =
    typ === "czas" ? (
      <NumField
        stepper={stepper}
        kind="time"
        label={`Czas, seria ${n}`}
        value={set.czas_s}
        min={1}
        max={7200}
        invalid={isInvalid}
        onCommit={(v) => actions.change(set.id, { czas_s: v })}
      />
    ) : (
      <NumField
        stepper={stepper}
        kind="int"
        label={`Powtórzenia, seria ${n}`}
        value={set.powtorzenia}
        max={500}
        invalid={isInvalid && !set.powtorzenia}
        onCommit={(v) => actions.change(set.id, { powtorzenia: v })}
      />
    );
  return { weight, amount };
}

export function SetTable(props: SetsProps) {
  const { ex, last, actions } = props;
  const typ = ex.migawka.typ_pomiaru;
  return (
    <table className="hidden lg:table w-full mt-5 border-separate border-spacing-y-1.5">
      <thead>
        <tr className="text-[11px] uppercase tracking-[0.08em] text-muted">
          <th className="font-semibold text-center w-14">Seria</th>
          <th className="font-semibold text-left w-24">Poprzedni</th>
          {typ === "ciezar_powtorzenia" && (
            <th className="font-semibold">{weightHeader(ex.migawka.tryb_obciazenia, false)}</th>
          )}
          <th className="font-semibold">{typ === "czas" ? "Czas" : "Powt."}</th>
          <th className="font-semibold w-24">RPE</th>
          <th className="font-semibold w-14">OK</th>
          <th className="w-10">
            <span className="sr-only">Usuń</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {ex.serie.map((s, i) => {
          const { weight, amount } = valueFields({ ...props, set: s, index: i });
          return (
            <tr key={s.id} className={cx(s.wykonano && "[&>td]:bg-lime-soft/70")}>
              <td className="text-center rounded-l-[12px] py-1.5">
                <span
                  className={cx("num text-[20px]", s.typ === "rozgrzewkowa" && "text-muted")}
                  title={s.typ === "rozgrzewkowa" ? "Seria rozgrzewkowa" : undefined}
                >
                  {setLabel(ex, i)}
                </span>
              </td>
              <td className="text-muted text-[14px]">{prevForSet(last, ex, s) ?? "—"}</td>
              {weight && <td className="px-1">{weight}</td>}
              <td className="px-1">{amount}</td>
              <td className="px-1">
                <NumField
                  kind="rpe"
                  label={`RPE, seria ${i + 1}`}
                  value={s.rpe}
                  min={1}
                  max={10}
                  onCommit={(v) => actions.change(s.id, { rpe: v })}
                />
              </td>
              <td className="text-center">
                <CheckButton
                  done={!!s.wykonano}
                  onToggle={() => actions.toggle(s)}
                  label={`Seria ${i + 1} wykonana`}
                />
              </td>
              <td className="rounded-r-[12px] text-center">
                <IconButton
                  icon="x"
                  label={`Usuń serię ${i + 1}`}
                  size={34}
                  onClick={() => actions.remove(s.id)}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function SetList(props: SetsProps) {
  const { ex, actions } = props;
  const withWeight = ex.migawka.typ_pomiaru === "ciezar_powtorzenia";
  const columns = withWeight ? "grid-cols-[24px_1fr_1fr_56px]" : "grid-cols-[24px_1fr_56px]";
  return (
    <>
      <div
        className={cx(
          "grid gap-1.5 px-3 text-[11px] uppercase tracking-[0.08em] text-muted font-semibold mb-2",
          columns,
        )}
      >
        <span>#</span>
        {withWeight && <span className="text-center">{weightHeader(ex.migawka.tryb_obciazenia, true)}</span>}
        <span className="text-center">{ex.migawka.typ_pomiaru === "czas" ? "Czas" : "Powt."}</span>
        <span />
      </div>
      <ul className="flex flex-col gap-2.5">
        {ex.serie.map((s, i) => {
          const { weight, amount } = valueFields({ ...props, set: s, index: i, stepper: true });
          return (
            <li
              key={s.id}
              className={cx(
                "grid gap-1.5 items-center rounded-[16px] border p-2",
                columns,
                s.wykonano ? "bg-lime-soft/70 border-lime/25" : "bg-card border-line",
              )}
            >
              <button
                type="button"
                onClick={() => actions.openOptions(s.id)}
                aria-label={`Opcje serii ${i + 1}`}
                className={cx("num text-[20px] text-center", s.typ === "rozgrzewkowa" && "text-muted")}
              >
                {setLabel(ex, i)}
              </button>
              {weight}
              {amount}
              <CheckButton
                done={!!s.wykonano}
                onToggle={() => actions.toggle(s)}
                label={`Seria ${i + 1} wykonana`}
                size={56}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
