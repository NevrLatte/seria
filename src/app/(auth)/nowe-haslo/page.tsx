import { Suspense } from "react";
import { NewPasswordForm } from "./form";

export const metadata = { title: "Nowe hasło" };

export default function Page() {
  return (
    <Suspense>
      <NewPasswordForm />
    </Suspense>
  );
}
