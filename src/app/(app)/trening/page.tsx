import { Suspense } from "react";
import { TrainingView } from "./view";

export const metadata = { title: "Trening" };

export default function Page() {
  return (
    <Suspense>
      <TrainingView />
    </Suspense>
  );
}
