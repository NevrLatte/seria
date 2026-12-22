import { Suspense } from "react";
import { ProgressView } from "./view";

export const metadata = { title: "Postępy" };

export default function Page() {
  return (
    <Suspense>
      <ProgressView />
    </Suspense>
  );
}
