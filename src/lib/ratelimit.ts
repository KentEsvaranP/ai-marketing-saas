import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "@/lib/redis";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/http";
import { PLANS, type Plan } from "@/lib/plans";
import { log } from "@/lib/logger";

/**
 * Layer 9: per-user AND per-IP sliding-window limits in Redis.
 * Production fails CLOSED if Redis is missing: an unlimited AI endpoint is a billing incident.
 */
const limiters = new Map<string, Ratelimit>();

function limiter(name: string, perMinute: number): Ratelimit | null {
  const r = redis();
  if (!r) return null;
  const key = `${name}:${perMinute}`;
  if (!limiters.has(key)) {
    limiters.set(key, new Ratelimit({
      redis: r,
      limiter: Ratelimit.slidingWindow(perMinute, "60 s"),
      prefix: `rl:${name}`,
      analytics: false
    }));
  }
  return limiters.get(key)!;
}

async function check(name: string, id: string, perMinute: number) {
  const l = limiter(name, perMinute);
  if (!l) {
    if (env.isProd) throw new ApiError(503, "Service temporarily unavailable");
    log.warn("ratelimit_disabled_dev", { name });
    return;
  }
  const { success, reset } = await l.limit(id);
  if (!success) {
    const wait = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    throw new ApiError(429, `Slow down a little and try again in ${wait}s.`, { "Retry-After": String(wait) });
  }
}

export async function enforceRateLimits(opts: { userId: string; ip: string; plan: Plan }) {
  await check("user", opts.userId, PLANS[opts.plan].requestsPerMinute);
  // IP guard catches many accounts sharing one bot IP (scenario: 18,000 requests from one IP).
  await check("ip", opts.ip, 60);
}

/** Unauthenticated endpoints (login, contact forms). */
export async function enforceIpLimit(ip: string, perMinute = 10) {
  await check("public", ip, perMinute);
}
