"use client";

/** Zakładka „Gotowe plany” panelu administratora: lista szablonów, archiwizacja i przywracanie. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink, Chip, ErrorState, Skeleton, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { CEL_LABEL, formatDate, POZIOM_LABEL, STATUS_PLANU_LABEL } from "@/lib/format";
import type { AdminTemplate } from "@/lib/types";
import { AdminTable } from "./shared";

const STATUS_TONE: Record<string, "lime" | "orange"> = { opublikowany: "lime", szkic: "orange" };

export function TemplatesTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["admin", "templates"],
    queryFn: ({ signal }) => api.get<{ items: AdminTemplate[] }>("/api/admin/templates", signal),
  });
  const [busy, setBusy] = useState<string | null>(null);

  /** Archiwizuje szablon albo przywraca zarchiwizowany. Kopie użytkowników się nie zmieniają. */
  const toggleArchive = async (t: AdminTemplate) => {
    const archive = t.status !== "zarchiwizowany";
    setBusy(t.id);
    try {
      await api.post(`/api/admin/templates/${t.id}/archive`, { zarchiwizowany: archive });
      toast(
        archive
          ? `Zarchiwizowano „${t.nazwa}”. Kopie użytkowników zostają bez zmian.`
          : `Przywrócono „${t.nazwa}”.`,
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin"] }),
        qc.invalidateQueries({ queryKey: ["templates"] }),
      ]);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted text-[14px]">
          Gotowe plany widoczne dla wszystkich użytkowników. Zmiany nie wpływają na skopiowane już plany.
        </p>
        <ButtonLink href="/admin/plany/nowy" icon="plus">
          Nowy gotowy plan
        </ButtonLink>
      </div>

      {list.isError ? (
        <div className="mt-4">
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        </div>
      ) : !list.data ? (
        <Skeleton className="h-48 mt-4" />
      ) : (
        <div className="overflow-x-auto mt-4 -mx-1">
          <AdminTable
            className="min-w-[760px]"
            columns={["Plan", "Cel · poziom", "Układ", "Status", "Kopie", "Akcje"]}
          >
            {list.data.items.map((t) => (
              <tr key={t.id} className="[&>td]:px-3 [&>td]:py-2.5">
                <td>
                  <Link href={`/admin/plany/${t.id}`} className="font-semibold hover:underline">
                    {t.nazwa}
                  </Link>
                  <span className="block text-muted text-[12px]">zmieniono {formatDate(t.zmieniono)}</span>
                </td>
                <td className="text-muted">
                  {CEL_LABEL[t.cel ?? ""] ?? "—"} · {POZIOM_LABEL[t.poziom ?? ""] ?? "—"}
                </td>
                <td className="text-muted whitespace-nowrap">
                  {t.dni_w_tygodniu} dni × {t.liczba_tygodni} tyg.
                </td>
                <td>
                  <Chip tone={STATUS_TONE[t.status] ?? "neutral"}>{STATUS_PLANU_LABEL[t.status]}</Chip>
                </td>
                <td className="num text-[17px]">{t.kopie}</td>
                <td>
                  <div className="flex gap-2">
                    <ButtonLink size="sm" variant="secondary" href={`/admin/plany/${t.id}`}>
                      Edytuj
                    </ButtonLink>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === t.id}
                      onClick={() => toggleArchive(t)}
                    >
                      {t.status === "zarchiwizowany" ? "Przywróć" : "Archiwizuj"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </div>
      )}
    </div>
  );
}
