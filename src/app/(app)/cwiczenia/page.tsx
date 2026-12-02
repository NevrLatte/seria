import { Suspense } from "react";
import { CatalogView } from "./view";

export const metadata = { title: "Baza ćwiczeń" };

export default function Page() {
  return (
    <Suspense>
      <CatalogView />
    </Suspense>
  );
}
