/** Klient API przeglądarki – wspólna obsługa błędów, CSRF i braku sieci. */

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public details?: unknown,
  ) {
    super(message);
  }
  get offline() {
    return this.status === 0;
  }
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem("seria_urzadzenie");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("seria_urzadzenie", id);
    }
    return id;
  } catch {
    return "brak-localstorage-0000";
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; signal?: AbortSignal; raw?: boolean } = {},
): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: opts.signal,
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(method !== "GET" ? { "X-Seria": "1" } : {}),
        "X-Seria-Urzadzenie": deviceId(),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiClientError(0, "offline", "Brak połączenia z serwerem. Sprawdź internet.");
  }
  if (opts.raw && res.ok) return res as unknown as T;
  let data: unknown = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (
      data as {
        error?: { code?: string; message?: string; fields?: Record<string, string>; details?: unknown };
      } | null
    )?.error;
    if (res.status === 401 && typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent("seria:unauthorized"));
    throw new ApiClientError(
      res.status,
      err?.code ?? "blad",
      err?.message ??
        (res.status >= 500 ? "Błąd serwera. Spróbuj ponownie za chwilę." : "Nie udało się wykonać operacji."),
      err?.fields,
      err?.details,
    );
  }
  return data as T;
}

export const api = {
  get: <T>(p: string, signal?: AbortSignal) => apiFetch<T>(p, { signal }),
  post: <T>(p: string, body: unknown = {}) => apiFetch<T>(p, { method: "POST", body }),
  put: <T>(p: string, body: unknown) => apiFetch<T>(p, { method: "PUT", body }),
  patch: <T>(p: string, body: unknown) => apiFetch<T>(p, { method: "PATCH", body }),
  del: <T>(p: string, body?: unknown) => apiFetch<T>(p, { method: "DELETE", body }),
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiClientError) return e.message;
  if (e instanceof Error) return e.message;
  return "Wystąpił nieoczekiwany błąd";
}

/** Pobranie pliku (CSV/JSON) z zachowaniem sesji. */
export async function downloadFile(path: string, fallbackName: string) {
  const res = await apiFetch<Response>(path, { raw: true });
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
