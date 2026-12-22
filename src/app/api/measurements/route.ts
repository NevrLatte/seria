import { api, body, num } from "@/server/http";
import { prisma } from "@/server/db";
import { measurementSchema } from "@/lib/validation";
import { dateOnlyUtc } from "@/lib/time";
import { conflict } from "@/server/errors";

export const GET = api.user(async ({ session }) => {
  const rows = await prisma.pomiarCiala.findMany({
    where: { uzytkownik_id: session.user.id },
    orderBy: { data_pomiaru: "desc" },
  });
  return {
    items: rows.map((r) => ({
      id: r.id,
      data_pomiaru: r.data_pomiaru.toISOString().slice(0, 10),
      masa_kg: num(r.masa_kg),
      tkanka_tluszczowa_proc: num(r.tkanka_tluszczowa_proc),
    })),
  };
});

export const POST = api.user(async ({ req, session }) => {
  const d = await body(req, measurementSchema);
  if (d.data_pomiaru > new Date().toISOString().slice(0, 10))
    throw conflict("data_w_przyszlosci", "Data pomiaru nie może być w przyszłości");
  const exists = await prisma.pomiarCiala.findUnique({
    where: {
      uzytkownik_id_data_pomiaru: {
        uzytkownik_id: session.user.id,
        data_pomiaru: dateOnlyUtc(d.data_pomiaru),
      },
    },
  });
  if (exists) throw conflict("duplikat", "Masz już pomiar z tego dnia – edytuj go");
  const r = await prisma.pomiarCiala.create({
    data: {
      uzytkownik_id: session.user.id,
      data_pomiaru: dateOnlyUtc(d.data_pomiaru),
      masa_kg: d.masa_kg,
      tkanka_tluszczowa_proc: d.tkanka_tluszczowa_proc,
    },
  });
  return { id: r.id };
});
