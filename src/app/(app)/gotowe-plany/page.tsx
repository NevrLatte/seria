import { Suspense } from "react";
import { TemplatesView } from "./view";

export const metadata = { title: "Gotowe plany" };

export default function Page() {
  return (
    <Suspense>
      <TemplatesView />
    </Suspense>
  );
}
