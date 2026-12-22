import { z } from "zod";
import { api, body, idParam } from "@/server/http";
import { deleteWorkout, editWorkout } from "@/server/workouts";
import { setValuesSchema, typSerii, uuid } from "@/lib/validation";

const editSchema = z.object({
  wersja: z.number().int(),
  tytul: z.string().trim().min(1, "Podaj tytuł").max(80, "Tytuł jest za długi"),
  notatki: z.string().max(2000).nullable(),
  rozpoczeto: z.iso.datetime({ offset: true }),
  zakonczono: z.iso.datetime({ offset: true }),
  cwiczenia: z
    .array(
      z.object({
        id: uuid,
        notatka: z.string().max(1000).nullable(),
        serie: z
          .array(
            z.object({
              id: uuid.optional(),
              typ: typSerii,
              ciezar_kg: setValuesSchema.shape.ciezar_kg.unwrap(),
              powtorzenia: setValuesSchema.shape.powtorzenia.unwrap(),
              czas_s: setValuesSchema.shape.czas_s.unwrap(),
              rpe: setValuesSchema.shape.rpe.unwrap(),
            }),
          )
          .max(30),
      }),
    )
    .max(40),
});

export const PUT = api.user(async ({ req, params, session }) => {
  const d = await body(req, editSchema);
  return {
    trening: await editWorkout(session.user.id, idParam(params), d as Parameters<typeof editWorkout>[2]),
  };
});

export const DELETE = api.user(async ({ params, session }) =>
  deleteWorkout(session.user.id, idParam(params)),
);
