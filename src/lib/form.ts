"use client";
/** Formularze: React Hook Form + wspólne schematy Zod (te same co na serwerze). */
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldValues, type Path, type UseFormProps, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { ApiClientError } from "./api";

export function useZodForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  opts: Omit<UseFormProps<z.input<S>, unknown, z.output<S>>, "resolver"> = {},
) {
  return useForm<z.input<S>, unknown, z.output<S>>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as any,
    mode: "onTouched",
    ...opts,
  });
}

/** Przenosi błędy pól z odpowiedzi API do formularza; zwraca komunikat ogólny. */
export function applyServerErrors<T extends FieldValues>(
  form: UseFormReturn<T, unknown, FieldValues>,
  e: unknown,
): string {
  if (e instanceof ApiClientError) {
    if (e.fields) {
      for (const [k, msg] of Object.entries(e.fields)) {
        try {
          form.setError(k as Path<T>, { type: "server", message: msg });
        } catch {
          /* pole spoza formularza */
        }
      }
    }
    return e.message;
  }
  return e instanceof Error ? e.message : "Wystąpił nieoczekiwany błąd";
}
