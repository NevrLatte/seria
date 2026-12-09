"use client";

/** Arkusze ekranu treningu: opcje ćwiczenia (kolejność, rozgrzewka, usunięcie, notatka) i opcje serii (RPE, typ). */
import { Button, Modal } from "@/components/ui";
import { NumField } from "./fields";
import type { Ex, SetRow } from "./exercise-utils";
import { MenuItem, NoteField } from "./parts";

interface ExerciseMenuProps {
  open: boolean;
  onClose: () => void;
  ex: Ex;
  isFirst: boolean;
  isLast: boolean;
  hasTechnique: boolean;
  onShowList: () => void;
  onShowTechnique: () => void;
  onAddWarmup: () => void;
  onMove: (direction: -1 | 1) => void;
  onAddExercise: () => void;
  onRemove: () => void;
  onSaveNote: (note: string) => void;
}

export function ExerciseMenu(props: ExerciseMenuProps) {
  const { open, onClose, ex } = props;
  /** Zamyka arkusz i wykonuje akcję. */
  const closeThen = (action: () => void) => () => {
    onClose();
    action();
  };
  const removeExercise = () => {
    const hasDoneSets = ex.serie.some((s) => s.wykonano);
    if (hasDoneSets && !confirm("To ćwiczenie ma wykonane serie. Usunąć je z treningu?")) return;
    props.onRemove();
  };

  return (
    <Modal open={open} onClose={onClose} title={ex.migawka.nazwa_cwiczenia} sheet>
      <ul className="flex flex-col gap-1">
        <MenuItem
          icon="history"
          label="Lista ćwiczeń"
          className="lg:hidden"
          onClick={closeThen(props.onShowList)}
        />
        <MenuItem icon="flame" label="Dodaj serię rozgrzewkową" onClick={closeThen(props.onAddWarmup)} />
        {props.hasTechnique && (
          <MenuItem icon="info" label="Technika" onClick={closeThen(props.onShowTechnique)} />
        )}
        <MenuItem
          icon="arrow-up"
          label="Przesuń wyżej"
          disabled={props.isFirst}
          onClick={() => props.onMove(-1)}
        />
        <MenuItem
          icon="arrow-down"
          label="Przesuń niżej"
          disabled={props.isLast}
          onClick={() => props.onMove(1)}
        />
        <MenuItem icon="plus" label="Dodaj ćwiczenie" onClick={closeThen(props.onAddExercise)} />
        <MenuItem icon="trash" label="Usuń ćwiczenie z treningu" danger onClick={closeThen(removeExercise)} />
      </ul>
      <div className="lg:hidden mt-4">
        <NoteField
          key={ex.id}
          label="Notatka do ćwiczenia"
          value={ex.notatka ?? ""}
          placeholder="np. lekki ból lędźwi przy 3. serii"
          onSave={props.onSaveNote}
        />
      </div>
    </Modal>
  );
}

interface SetOptionsProps {
  set: SetRow;
  onClose: () => void;
  onChangeRpe: (rpe: number | null) => void;
  onToggleType: () => void;
  onRemove: () => void;
}

export function SetOptionsSheet({ set, onClose, onChangeRpe, onToggleType, onRemove }: SetOptionsProps) {
  return (
    <Modal open onClose={onClose} title={`Seria ${set.numer}`} sheet>
      <div className="space-y-4">
        <div>
          <p className="label">RPE (1–10, co 0,5)</p>
          <NumField stepper kind="rpe" label="RPE" value={set.rpe} min={1} max={10} onCommit={onChangeRpe} />
        </div>
        <Button variant="secondary" block onClick={onToggleType}>
          {set.typ === "robocza" ? "Oznacz jako rozgrzewkową" : "Oznacz jako roboczą"}
        </Button>
        <Button
          variant="danger"
          block
          icon="trash"
          onClick={() => {
            onClose();
            onRemove();
          }}
        >
          Usuń serię
        </Button>
      </div>
    </Modal>
  );
}
