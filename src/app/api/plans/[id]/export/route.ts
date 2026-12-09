import { NextResponse } from "next/server";
import { api, idParam } from "@/server/http";
import { getPlanForRead, planToInput } from "@/server/plans";
import { slugify } from "@/lib/text";

/** Eksport definicji planu do JSON (format zgodny z importem/edytorem). */
export const GET = api.user(async ({ params, session }) => {
  const p = await getPlanForRead(session.user.id, session.user.rola === "admin", idParam(params));
  const def = {
    format: "seria-plan",
    wersja: 1,
    plan: planToInput(p),
    cwiczenia: Object.fromEntries(
      p.dni.flatMap((d) => d.cwiczenia.map((c) => [c.cwiczenie_id, c.cwiczenie.nazwa])),
    ),
  };
  return new NextResponse(JSON.stringify(def, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="plan-${slugify(p.nazwa)}.json"`,
    },
  });
});
