import { api, body, idParam } from "@/server/http";
import { deletePlan, getPlanForRead, updatePlan } from "@/server/plans";
import { planSchema } from "@/lib/validation";
import { notFound } from "@/server/errors";
import { prisma } from "@/server/db";

export const GET = api.user(async ({ params, session }) => {
  const p = await getPlanForRead(session.user.id, false, idParam(params));
  if (p.wlasciciel_id !== session.user.id) throw notFound("Nie znaleziono planu");
  const realizacje = await prisma.realizacjaPlanu.findMany({
    where: { plan_id: p.id, uzytkownik_id: session.user.id },
    orderBy: { utworzono: "desc" },
    select: {
      id: true,
      aktywna: true,
      biezacy_tydzien: true,
      data_startu: true,
      data_zakonczenia: true,
      powod_zakonczenia: true,
    },
  });
  return { plan: p, realizacje };
});

export const PUT = api.user(async ({ req, params, session }) => {
  const d = await body(req, planSchema);
  return { plan: await updatePlan(session.user.id, idParam(params), d) };
});

export const DELETE = api.user(async ({ params, session }) => deletePlan(session.user.id, idParam(params)));
