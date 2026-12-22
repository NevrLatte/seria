"use client";

import { Button, ButtonLink, Icon, Logo } from "@/components/ui";

/** Strona zastępcza service workera dla ekranów, których nie ma jeszcze w pamięci urządzenia. */
export function OfflineView() {
  return (
    <main id="tresc" className="min-h-dvh flex items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <Logo size={30} className="mb-8" />
        <div>
          <span className="w-14 h-14 rounded-full bg-orange-soft text-orange inline-flex items-center justify-center mb-4">
            <Icon name="wifi-off" size={26} />
          </span>
        </div>
        <h1 className="text-[22px] font-semibold mb-2">Ten ekran wymaga internetu</h1>
        <p className="text-muted">
          Nie masz teraz połączenia, a tej strony nie ma jeszcze na urządzeniu. Trening, plan i baza ćwiczeń
          działają offline – wróć do nich, a zmiany wyślemy, gdy sieć wróci.
        </p>
        <div className="flex flex-col gap-3 mt-6">
          <ButtonLink href="/trening" icon="play" block>
            Przejdź do treningu
          </ButtonLink>
          <ButtonLink href="/pulpit" variant="secondary" block>
            Pulpit
          </ButtonLink>
          <Button variant="ghost" icon="refresh" onClick={() => location.reload()}>
            Spróbuj ponownie
          </Button>
        </div>
      </div>
    </main>
  );
}
