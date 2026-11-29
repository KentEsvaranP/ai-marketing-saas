import "server-only";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";

let client: Redis | null | undefined;

/** Shared fast store for rate limits and caches (Layers 9, 10). Null when not configured (dev only). */
export function redis(): Redis | null {
  if (client !== undefined) return client;
  client = env.redisUrl() && env.redisToken()
    ? new Redis({ url: env.redisUrl(), token: env.redisToken() })
    : null;
  return client;
}
