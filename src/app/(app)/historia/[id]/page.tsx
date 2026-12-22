import { Suspense } from "react";
import { WorkoutHistoryView } from "./view";

export const metadata = { title: "Trening" };

export default function Page() {
  return (
    <Suspense>
      <WorkoutHistoryView />
    </Suspense>
  );
}
