// In-memory limiter: fine for a single PM2 process. Move to the DB if you ever scale out.
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true as const };
  }
  entry.count++;
  if (entry.count > max) return { ok: false as const, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  return { ok: true as const };
}
