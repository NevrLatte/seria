import { NextResponse } from "next/server";
import { api, query } from "@/server/http";
import { exportCsv } from "@/server/stats";
import { historyQuery } from "../filters";
import { rateLimit } from "@/server/rate-limit";

export const GET = api.user(async ({ req, session }) => {
  rateLimit(`csv:${session.user.id}`, 20, 60_000);
  const csv = await exportCsv(session.user.id, session.user.strefa_czasowa, query(req, historyQuery));
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="seria-treningi-${date}.csv"`,
    },
  });
});
