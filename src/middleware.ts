import { NextResponse, type NextRequest } from "next/server";

/** Strona główna: przekierowanie do pulpitu (z ciasteczkiem sesji) albo do logowania. Pozostałe trasy chroni API + klient. */
export function middleware(req: NextRequest) {
  const has = req.cookies.has("seria_sesja");
  return NextResponse.redirect(new URL(has ? "/pulpit" : "/logowanie", req.url));
}

export const config = { matcher: ["/"] };
