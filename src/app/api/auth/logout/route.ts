import { api } from "@/server/http";
import { clearSessionCookie, endSession, getSession } from "@/server/auth";

export const POST = api.public(async () => {
  const s = await getSession();
  if (s) await endSession(s.sessionId);
  else await clearSessionCookie();
  return { ok: true };
});
