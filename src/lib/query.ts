/** TanStack Query: wspólny klient zapytań. */
import { QueryClient } from "@tanstack/react-query";
import { ApiClientError } from "./api";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: (count, err) => {
          if (err instanceof ApiClientError && (err.status === 0 || (err.status >= 400 && err.status < 500)))
            return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}
