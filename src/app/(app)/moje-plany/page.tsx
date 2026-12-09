import { Suspense } from "react";
import { MyPlansView } from "./view";

export const metadata = { title: "Moje plany" };

export default function Page() {
  return (
    <Suspense>
      <MyPlansView />
    </Suspense>
  );
}
