"use client";

/** Zakładka „Dziennik” panelu administratora: zdarzenia audytowe (tylko do odczytu), stronicowane. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useUser } from "@/components/providers/session";
import { Button, ErrorState, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { AuditLog } from "@/lib/types";
import { AdminTable } from "./shared";

/** Czytelne nazwy akcji; nieznane pokazujemy jako nazwę techniczną ze spacjami. */
const AKCJA_LABEL: Record<string, string> = {
  utworzenie_konta: "Utworzenie konta",
  edycja_konta: "Edycja konta",
  blokada_konta: "Blokada konta",
  odblokowanie_konta: "Odblokowanie konta",
  zmiana_roli: "Zmiana roli",
  wymuszenie_resetu_hasla: "Wymuszenie zmiany hasła",
  zmiana_hasla: "Zmiana hasła",
  reset_hasla: "Reset hasła",
  usuniecie_konta: "Usunięcie konta",
  korekta_treningu: "Korekta treningu",
  usuniecie_treningu: "Usunięcie treningu",
  akceptacja_cwiczenia: "Akceptacja ćwiczenia",
  odrzucenie_cwiczenia: "Odrzucenie ćwiczenia",
  propozycja_cwiczenia: "Propozycja ćwiczenia",
  utworzenie_cwiczenia: "Dodanie ćwiczenia",
  edycja_cwiczenia: "Edycja ćwiczenia",
  zmiana_statusu_cwiczenia: "Zmiana statusu ćwiczenia",
  utworzenie_szablonu: "Nowy gotowy plan",
  edycja_szablonu: "Edycja gotowego planu",
  archiwizacja_szablonu: "Archiwizacja gotowego planu",
  przywrocenie_szablonu: "Przywrócenie gotowego planu",
  ukrycie_cwiczenia: "Ukrycie ćwiczenia",
  publikacja_cwiczenia: "Publikacja ćwiczenia",
  cwiczenie_status_opublikowane: "Publikacja ćwiczenia",
  cwiczenie_status_ukryte: "Ukrycie ćwiczenia",
  cwiczenie_status_szkic: "Ćwiczenie → szkic",
  cwiczenie_status_oczekuje: "Ćwiczenie → oczekuje",
};

export function AuditTab() {
  const me = useUser();
  const [strona, setStrona] = useState(1);
  const list = useQuery({
    queryKey: ["admin", "audit", strona],
    queryFn: ({ signal }) => api.get<AuditLog>(`/api/admin/audit?strona=${strona}`, signal),
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.rozmiar)) : 1;
  return (
    <div>
      <p className="text-muted text-[14px]">
        Dziennik zdarzeń jest tylko do odczytu. Nie zapisujemy w nim haseł, tokenów ani treści prywatnych
        notatek.
      </p>
      {list.isError ? (
        <div className="mt-4">
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        </div>
      ) : !d ? (
        <Skeleton className="h-64 mt-4" />
      ) : (
        <>
          <div className="overflow-x-auto mt-4 -mx-1">
            <AdminTable
              className="min-w-[760px]"
              columns={["Kiedy", "Kto", "Zdarzenie", "Obiekt", "Szczegóły"]}
            >
              {d.items.map((r) => (
                <tr key={r.id} className="[&>td]:px-3 [&>td]:py-2.5 align-top">
                  <td className="text-muted whitespace-nowrap">
                    {formatDate(r.utworzono, me.strefa_czasowa)},{" "}
                    {new Date(r.utworzono).toLocaleTimeString("pl-PL", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: me.strefa_czasowa,
                    })}
                  </td>
                  <td>{r.wykonawca}</td>
                  <td className="font-semibold">{AKCJA_LABEL[r.akcja] ?? r.akcja.replace(/_/g, " ")}</td>
                  <td className="text-muted">
                    {r.typ_obiektu}
                    <span className="block text-[11px] text-faint font-mono">{r.obiekt_id?.slice(0, 8)}</span>
                  </td>
                  <td className="text-muted text-[12px] font-mono max-w-[320px] break-words">
                    {r.dane ? JSON.stringify(r.dane).slice(0, 200) : "—"}
                  </td>
                </tr>
              ))}
            </AdminTable>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <span className="text-muted text-[14px]">
              Strona {d.strona} z {pages} · {d.total} zdarzeń
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon="chevron-left"
                disabled={strona <= 1}
                onClick={() => setStrona((s) => s - 1)}
              >
                Nowsze
              </Button>
              <Button
                variant="secondary"
                size="sm"
                iconRight="chevron-right"
                disabled={strona >= pages}
                onClick={() => setStrona((s) => s + 1)}
              >
                Starsze
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
