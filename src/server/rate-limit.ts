import { env } from "./env";
import { ApiError } from "./errors";

/**
 * Prosty limiter okna stałego w pamięci procesu (modularny monolit = 1 instancja).
 * Przy skalowaniu poziomym należy przenieść liczniki do PostgreSQL/Redis – opisane w docs/architecture.md.
 */
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): void {
  if (env.disableRateLimit) return;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    }
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    const sec = Math.ceil((b.reset - now) / 1000);
    throw new ApiError(429, "limit_zapytan", `Zbyt wiele prób. Spróbuj ponownie za ${sec} s.`);
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}
