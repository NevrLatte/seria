import { Suspense } from "react";
import { VerifyView } from "./verify";

export const metadata = { title: "Potwierdzenie adresu e-mail" };

export default function Page() {
  return (
    <Suspense>
      <VerifyView />
    </Suspense>
  );
}
