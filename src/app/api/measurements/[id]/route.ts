import { api, body, idParam } from "@/server/http";
import { prisma } from "@/server/db";
import { measurementSchema } from "@/lib/validation";
import { dateOnlyUtc } from "@/lib/time";
import { notFound } from "@/server/errors";

async function own(userId: string, id: string) {
  const r = await prisma.pomiarCiala.findUnique({ where: { id } });
  if (!r || r.uzytkownik_id !== userId) throw notFound("Nie znaleziono pomiaru");
  return r;
}

export const PUT = api.user(async ({ req, params, session }) => {
  const r = await own(session.user.id, idParam(params));
  const d = await body(req, measurementSchema);
  await prisma.pomiarCiala.update({
    where: { id: r.id },
    data: {
      data_pomiaru: dateOnlyUtc(d.data_pomiaru),
      masa_kg: d.masa_kg,
      tkanka_tluszczowa_proc: d.tkanka_tluszczowa_proc,
    },
  });
  return { ok: true };
});

export const DELETE = api.user(async ({ params, session }) => {
  const r = await own(session.user.id, idParam(params));
  await prisma.pomiarCiala.delete({ where: { id: r.id } });
  return { ok: true };
});
