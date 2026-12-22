import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z, ZodError } from "zod";
import "@/lib/zod-pl";
import { requireAdmin, requireUser, type SessionCtx } from "./auth";
import { env } from "./env";
import { ApiError } from "./errors";

type Params = Record<string, string>;
interface Ctx<S> {
  req: NextRequest;
  params: Params;
  session: S;
}
type AuthMode = "none" | "user" | "admin";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Ochrona CSRF: ciasteczko SameSite=Lax + wymagany nagłówek X-Seria (wymusza preflight CORS) + zgodność Origin. */
function checkCsrf(req: NextRequest) {
  if (!MUTATING.has(req.method)) return;
  if (req.headers.get("x-seria") !== "1") throw new ApiError(403, "csrf", "Nieprawidłowe żądanie (CSRF)");
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let ok = false;
    try {
      const o = new URL(origin);
      ok = o.host === host || origin === new URL(env.appUrl).origin;
    } catch {
      ok = false;
    }
    if (!ok) throw new ApiError(403, "csrf", "Nieprawidłowe pochodzenie żądania");
  }
}

export function toErrorResponse(e: unknown): NextResponse {
  if (e instanceof ApiError) {
    return NextResponse.json(
      { error: { code: e.code, message: e.message, fields: e.fields, details: e.details } },
      { status: e.status },
    );
  }
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] ??= issue.message;
    }
    return NextResponse.json(
      { error: { code: "niepoprawne_dane", message: "Popraw zaznaczone pola", fields } },
      { status: 400 },
    );
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002")
      return NextResponse.json(
        { error: { code: "duplikat", message: "Taki wpis już istnieje" } },
        { status: 409 },
      );
    if (e.code === "P2025")
      return NextResponse.json(
        { error: { code: "nie_znaleziono", message: "Nie znaleziono zasobu" } },
        { status: 404 },
      );
    if (e.code === "P2003")
      return NextResponse.json(
        { error: { code: "powiazanie", message: "Operacja narusza powiązania danych" } },
        { status: 409 },
      );
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/violates check constraint|23514/.test(msg)) {
    return NextResponse.json(
      { error: { code: "niepoprawne_dane", message: "Dane nie spełniają reguł poprawności" } },
      { status: 400 },
    );
  }
  // bez stack trace i SQL w odpowiedzi
  console.error("[api] nieobsłużony błąd:", e instanceof Error ? `${e.name}: ${e.message.slice(0, 500)}` : e);
  return NextResponse.json(
    { error: { code: "blad_serwera", message: "Wystąpił błąd serwera. Spróbuj ponownie." } },
    { status: 500 },
  );
}

function wrap<S>(mode: AuthMode, fn: (ctx: Ctx<S>) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<Params> }) => {
    try {
      checkCsrf(req);
      let session: unknown = null;
      if (mode === "user") session = await requireUser();
      if (mode === "admin") session = await requireAdmin();
      const params = context?.params ? await context.params : {};
      const result = await fn({ req, params, session: session as S });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

export const api = {
  public: (fn: (ctx: Ctx<null>) => Promise<unknown>) => wrap<null>("none", fn),
  user: (fn: (ctx: Ctx<SessionCtx>) => Promise<unknown>) => wrap<SessionCtx>("user", fn),
  admin: (fn: (ctx: Ctx<SessionCtx>) => Promise<unknown>) => wrap<SessionCtx>("admin", fn),
};

export async function body<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > 512_000) throw new ApiError(413, "za_duze", "Żądanie jest zbyt duże");
    raw = text ? JSON.parse(text) : {};
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "niepoprawny_json", "Niepoprawny format danych");
  }
  return schema.parse(raw);
}

export function query<T extends z.ZodType>(req: NextRequest, schema: T): z.infer<T> {
  const obj: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    obj[k] = v;
  });
  return schema.parse(obj);
}

export const uuidParam = z.uuid({ message: "Niepoprawny identyfikator" });
export function idParam(params: Params, key = "id"): string {
  const r = uuidParam.safeParse(params[key]);
  if (!r.success) throw new ApiError(404, "nie_znaleziono", "Nie znaleziono zasobu");
  return r.data;
}

/** Decimal Prisma → number (lub null). */
export function num(d: Prisma.Decimal | number | null | undefined): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === "number" ? d : d.toNumber();
}
