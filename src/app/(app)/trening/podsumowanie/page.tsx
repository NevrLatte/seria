import { Suspense } from "react";
import { SummaryView } from "./view";

export const metadata = { title: "Podsumowanie treningu" };

export default function Page() {
  return (
    <Suspense>
      <SummaryView />
    </Suspense>
  );
}
