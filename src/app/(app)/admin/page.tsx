import { Suspense } from "react";
import { AdminView } from "./view";

export const metadata = { title: "Panel administratora" };

export default function Page() {
  return (
    <Suspense>
      <AdminView />
    </Suspense>
  );
}
