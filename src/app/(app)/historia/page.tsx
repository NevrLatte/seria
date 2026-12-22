import { Suspense } from "react";
import { HistoryView } from "./view";

export const metadata = { title: "Historia treningów" };

export default function Page() {
  return (
    <Suspense>
      <HistoryView />
    </Suspense>
  );
}
