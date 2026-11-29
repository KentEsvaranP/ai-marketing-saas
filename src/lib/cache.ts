import "server-only";
import { redis } from "@/lib/redis";
import { log } from "@/lib/logger";

/**
 * Layer 10: read-through cache with a TTL on EVERY entry.
 * Cache failures never break the request: we fall through to the source.
 */
export async function cached<T>(key: string, ttlSeconds: number, produce: () => Promise<T>): Promise<{ value: T; hit: boolean }> {
  const r = redis();
  if (r) {
    try {
      const hit = await r.get<T>(key);
      if (hit !== null && hit !== undefined) {
        log.debug("cache_hit", { key });
        return { value: hit, hit: true };
      }
    } catch (e) {
      log.warn("cache_read_failed", { key, err: String(e) });
    }
  }
  const value = await produce();
  if (r) {
    try {
      await r.set(key, value, { ex: ttlSeconds });
    } catch (e) {
      log.warn("cache_write_failed", { key, err: String(e) });
    }
  }
  return { value, hit: false };
}

export async function invalidatePrefix(prefix: string) {
  const r = redis();
  if (!r) return 0;
  let cursor = "0";
  let removed = 0;
  do {
    const [next, keys] = await r.scan(cursor, { match: `${prefix}*`, count: 200 });
    cursor = String(next);
    if (keys.length) removed += await r.del(...keys);
  } while (cursor !== "0");
  return removed;
}
