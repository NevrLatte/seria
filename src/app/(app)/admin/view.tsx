"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import { ButtonLink, Card, Chip, EmptyState, StatCard, Tabs } from "@/components/ui";
import { AuditTab } from "@/features/admin/audit";
import { ExerciseEditDialog, ExercisesTab } from "@/features/admin/exercises";
import { ProposalsCard } from "@/features/admin/proposals";
import { TemplatesTab } from "@/features/admin/templates";
import { UsersTab } from "@/features/admin/users";
import { api } from "@/lib/api";
import { plural } from "@/lib/format";
import type { AdminStats } from "@/lib/types";

type Tab = "uzytkownicy" | "cwiczenia" | "plany" | "dziennik";
const TABS: Tab[] = ["uzytkownicy", "cwiczenia", "plany", "dziennik"];

export function AdminGate({ children }: { children: React.ReactNode }) {
  const user = useUser();
  if (user.rola !== "admin")
    return (
      <Card className="p-6 max-w-[640px]">
        <EmptyState
          icon="shield"
          title="Brak dostępu"
          action={
            <ButtonLink href="/pulpit" variant="secondary">
              Wróć na pulpit
            </ButtonLink>
          }
        >
          Panel administratora jest dostępny tylko dla kont z rolą administratora.
        </EmptyState>
      </Card>
    );
  return <>{children}</>;
}

export function AdminView() {
  return (
    <AdminGate>
      <AdminPanel />
    </AdminGate>
  );
}

function AdminPanel() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const tab = (TABS.includes(params.get("tab") as Tab) ? params.get("tab") : "uzytkownicy") as Tab;
  const [newEx, setNewEx] = useState(false);
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: ({ signal }) => api.get<AdminStats>("/api/admin/stats", signal),
  });
  const s = stats.data;
  const setTab = (t: Tab) =>
    router.replace(t === "uzytkownicy" ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  return (
    <>
      <AppHeader eyebrow={<Chip tone="orange">Rola: administrator</Chip>} title="Panel administratora" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 mb-5">
        <StatCard
          label="Konta użytkowników"
          value={s?.konta ?? "…"}
          sub={s ? `+${s.konta_tydzien} w tym tygodniu` : " "}
        />
        <StatCard label="Aktywni · 30 dni" value={s?.aktywni_30d ?? "…"} sub="min. 1 zapisany trening" />
        <StatCard
          label="Ćwiczenia w bazie"
          value={s?.cwiczenia_opublikowane ?? "…"}
          sub={
            s && s.propozycje_oczekujace > 0 ? (
              <span className="text-orange">
                {s.propozycje_oczekujace}{" "}
                {plural(s.propozycje_oczekujace, "propozycja", "propozycje", "propozycji")} do akceptacji
              </span>
            ) : (
              "brak propozycji do akceptacji"
            )
          }
        />
        <StatCard
          label="Gotowe plany"
          value={s?.szablony_opublikowane ?? "…"}
          sub={s ? `${s.szablony_szkice} ${plural(s.szablony_szkice, "szkic", "szkice", "szkiców")}` : " "}
        />
      </div>

      <Card className="p-4 lg:p-5 mb-5">
        <Tabs<Tab>
          label="Sekcje panelu"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "uzytkownicy", label: "Użytkownicy" },
            { value: "cwiczenia", label: "Baza ćwiczeń" },
            { value: "plany", label: "Gotowe plany" },
            { value: "dziennik", label: "Dziennik zdarzeń" },
          ]}
        />
        <div className="pt-4" role="tabpanel">
          {tab === "uzytkownicy" && (
            <UsersTab onChanged={() => void qc.invalidateQueries({ queryKey: ["admin", "stats"] })} />
          )}
          {tab === "cwiczenia" && <ExercisesTab />}
          {tab === "plany" && <TemplatesTab />}
          {tab === "dziennik" && <AuditTab />}
        </div>
      </Card>

      {(tab === "uzytkownicy" || tab === "cwiczenia") && <ProposalsCard onNew={() => setNewEx(true)} />}
      <ExerciseEditDialog open={newEx} exercise={null} onClose={() => setNewEx(false)} />
    </>
  );
}
