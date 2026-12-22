/** Typy odpowiedzi API wyprowadzone z funkcji serwera (import tylko typów – nic z serwera nie trafia do paczki klienta). */
import type {
  dashboard,
  historyList,
  historyCalendar,
  historyPlans,
  progress,
  OfflinePackage,
} from "@/server/stats";
import type { ExerciseDTO, exerciseUserStats, dictionaries } from "@/server/exercises";
import type { PlanDTO, listMyPlans, listTemplates } from "@/server/plans";
import type { RealizationDTO, RealizationDay } from "@/server/realization";
import type { WorkoutDTO, FinishSummary, workoutSummary } from "@/server/workouts";

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

export type Dashboard = R<typeof dashboard>;
export type HistoryList = R<typeof historyList>;
export type HistoryItem = HistoryList["items"][number];
export type HistoryCalendar = R<typeof historyCalendar>;
export type HistoryPlans = R<typeof historyPlans>;
export type Progress = R<typeof progress>;
export type Dictionaries = R<typeof dictionaries>;
export type ExerciseStats = R<typeof exerciseUserStats>;
export type MyPlan = R<typeof listMyPlans>[number];
export type TemplateItem = R<typeof listTemplates>[number];
export type WorkoutSummaryDTO = R<typeof workoutSummary>;
export type {
  ExerciseDTO,
  PlanDTO,
  RealizationDTO,
  RealizationDay,
  WorkoutDTO,
  FinishSummary,
  OfflinePackage,
};
