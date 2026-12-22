/** Eksport historii do CSV (separator „;”, przecinek dziesiętny, BOM dla Excela). */
import { prisma } from "../db";
import { num } from "../http";
import { workoutInclude } from "../workouts";
import { STATUS_TRENINGU_LABEL } from "@/lib/format";
import { csvCell } from "@/lib/text";
import { historyWhere, type HistoryFilter } from "./history";

export async function exportCsv(userId: string, tz: string, f: HistoryFilter) {
  const where = historyWhere(userId, f, tz);
  const rows = await prisma.trening.findMany({
    where,
    include: { ...workoutInclude, realizacja: { include: { plan: { select: { nazwa: true } } } } },
    orderBy: { rozpoczeto: "asc" },
    take: 5000,
  });
  const sep = ";";
  const dec = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  const header = [
    "ID treningu",
    "ID serii",
    "Data",
    "Status",
    "Plan",
    "Dzień / tytuł",
    "Ćwiczenie",
    "Nr serii",
    "Typ serii",
    "Obciążenie łączne [kg]",
    "Tryb obciążenia",
    "Powtórzenia",
    "Czas [s]",
    "RPE",
    "Notatka do ćwiczenia",
    "Notatka do treningu",
  ];
  const lines = [header.map((h) => csvCell(h, sep)).join(sep)];
  for (const t of rows) {
    for (const c of t.cwiczenia) {
      for (const s of c.serie) {
        if (!s.wykonano) continue;
        lines.push(
          [
            t.id,
            s.id,
            fmtDate(t.rozpoczeto),
            STATUS_TRENINGU_LABEL[t.status],
            t.nazwa_planu ?? t.realizacja?.plan.nazwa ?? "Trening dowolny",
            t.tytul,
            c.nazwa_cwiczenia,
            s.numer,
            s.typ === "robocza" ? "robocza" : "rozgrzewkowa",
            dec(num(s.ciezar_kg)),
            c.tryb_obciazenia,
            s.powtorzenia ?? "",
            s.czas_s ?? "",
            dec(num(s.rpe)),
            c.notatka ?? "",
            t.notatki ?? "",
          ]
            .map((v) => csvCell(v, sep))
            .join(sep),
        );
      }
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
