/** Typy odpowiedzi API wyprowadzone z funkcji serwera (import tylko typów – nic z serwera nie trafia do paczki klienta). */
import type { ExerciseDTO, dictionaries } from "@/server/exercises";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

export type Dictionaries = R<typeof dictionaries>;
export type {
  ExerciseDTO,
};
