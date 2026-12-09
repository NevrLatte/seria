/** Typy odpowiedzi API wyprowadzone z funkcji serwera (import tylko typów – nic z serwera nie trafia do paczki klienta). */
import type { dashboard } from "@/server/stats";
import type { ExerciseDTO, dictionaries } from "@/server/exercises";
import type { PlanDTO, listMyPlans, listTemplates } from "@/server/plans";
import type { RealizationDTO, RealizationDay } from "@/server/realization";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

export type Dashboard = R<typeof dashboard>;
export type Dictionaries = R<typeof dictionaries>;
export type MyPlan = R<typeof listMyPlans>[number];
export type TemplateItem = R<typeof listTemplates>[number];
export type {
  ExerciseDTO,
  PlanDTO,
  RealizationDTO,
  RealizationDay,
};
