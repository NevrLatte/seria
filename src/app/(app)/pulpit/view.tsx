"use client";

import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import { ButtonLink, Card } from "@/components/ui";
import { formatLongDay, plural } from "@/lib/format";

export function DashboardView() {
  const user = useUser();
  const first = user.nazwa_wyswietlana.split(/\s+/)[0];
  const tz = user.strefa_czasowa;

  return (
    <>
      <AppHeader eyebrow={formatLongDay(new Date(), tz)} title={`Cześć, ${first}`} />
      <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 items-start">
        <Card className="p-6">
          <h2 className="text-[20px] font-bold">Baza ćwiczeń</h2>
          <p className="text-muted mt-2 text-[15px]">
            Przeglądaj ćwiczenia, filtruj je po partii mięśniowej, sprzęcie i poziomie trudności i sprawdzaj
            technikę wykonania.
          </p>
          <ButtonLink href="/cwiczenia" icon="dumbbell" className="mt-5">
            Przejdź do bazy ćwiczeń
          </ButtonLink>
        </Card>
        <Card className="p-6">
          <h2 className="text-[20px] font-bold">Twoje konto</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 mt-4 text-[15px]">
            <dt className="text-muted">E-mail</dt>
            <dd className="truncate">{user.email}</dd>
            <dt className="text-muted">Cel tygodniowy</dt>
            <dd>
              {user.cel_tygodniowy} {plural(user.cel_tygodniowy, "trening", "treningi", "treningów")}
            </dd>
            <dt className="text-muted">Strefa czasowa</dt>
            <dd>{tz}</dd>
          </dl>
        </Card>
      </div>
    </>
  );
}
