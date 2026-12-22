"use client";

/** Elementy wspólne zakładek panelu administratora. */
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/** Odświeża dane panelu i katalogu ćwiczeń po zmianie wykonanej przez administratora. */
export function useInvalidateAdmin() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["admin"] }),
      qc.invalidateQueries({ queryKey: ["catalog"] }),
      qc.invalidateQueries({ queryKey: ["exercise"] }),
    ]);
}

/** Tabela panelu: nagłówki kolumn + wiersze przekazane jako dzieci. */
export function AdminTable({
  columns,
  className,
  stickyHead,
  children,
}: {
  columns: string[];
  /** np. minimalna szerokość: "min-w-[760px]" */
  className?: string;
  stickyHead?: boolean;
  children: ReactNode;
}) {
  return (
    <table className={cx("w-full text-[14px]", className)}>
      <thead className={stickyHead ? "sticky top-0 bg-card" : undefined}>
        <tr className="text-left text-muted text-[11px] uppercase tracking-wide border-b border-line">
          {columns.map((c) => (
            <th key={c} scope="col" className="font-semibold px-3 py-2.5">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
  );
}
