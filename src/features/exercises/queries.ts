"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Dictionaries, ExerciseDTO, ExerciseStats, MyPlan } from "@/lib/types";

export const useCatalog = () =>
  useQuery({
    queryKey: ["catalog"],
    queryFn: ({ signal }) => api.get<{ items: ExerciseDTO[]; total: number }>("/api/exercises", signal),
    staleTime: 5 * 60_000,
  });

export const useDictionaries = () =>
  useQuery({
    queryKey: ["dictionaries"],
    queryFn: ({ signal }) => api.get<Dictionaries>("/api/dictionaries", signal),
    staleTime: 60 * 60_000,
  });

export const useExercise = (key: string | null) =>
  useQuery({
    queryKey: ["exercise", key],
    enabled: !!key,
    queryFn: ({ signal }) =>
      api.get<{ cwiczenie: ExerciseDTO; statystyki: ExerciseStats }>(
        `/api/exercises/${encodeURIComponent(key!)}`,
        signal,
      ),
  });

export const useMyPlans = () =>
  useQuery({
    queryKey: ["plans"],
    queryFn: ({ signal }) => api.get<{ items: MyPlan[] }>("/api/plans", signal),
  });
