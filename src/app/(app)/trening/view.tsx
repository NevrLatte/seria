"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/components/providers/session";
import { LoadingBlock } from "@/components/ui";
import { refreshPackage } from "@/lib/offline/sync";
import { ConflictPanel } from "@/features/workout/conflicts";
import {
  useActiveWorkout,
  useLocalDb,
  useOutboxProblems,
  usePackage,
  usePendingFor,
} from "@/features/workout/hooks";
import { StartScreen } from "@/features/workout/start-screen";
import { WorkoutScreen } from "@/features/workout/workout-screen";

export function TrainingView() {
  const db = useLocalDb();
  const { user, state } = useSession();
  const params = useSearchParams();
  const active = useActiveWorkout(db);
  const pkg = usePackage(db);
  const problems = useOutboxProblems(db);
  const pending = usePendingFor(db, active?.id);

  // świeży pakiet (plan na bieżący tydzień, aktywny trening z innego urządzenia) przy wejściu na ekran
  useEffect(() => {
    if (user && state === "ok") void refreshPackage(user.id);
  }, [user, state]);

  if (active === undefined || pkg === undefined)
    return <LoadingBlock rows={4} label="Wczytywanie treningu" />;
  return (
    <>
      {active ? (
        <WorkoutScreen
          key={active.id}
          db={db}
          w={active}
          pkg={pkg}
          pending={pending}
          top={<ConflictPanel db={db} entries={problems} />}
        />
      ) : (
        <>
          <ConflictPanel db={db} entries={problems} />
          <StartScreen db={db} pkg={pkg} preselect={params.get("dzien")} />
        </>
      )}
    </>
  );
}
