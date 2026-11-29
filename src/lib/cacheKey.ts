import { createHash } from "node:crypto";

/**
 * Layer 10: deterministic cache keys. Always include a version so a prompt or
 * tool change invalidates old entries, and an org scope for anything personalised
 * (never cache user A's answer under a key user B can hit).
 */
export function cacheKey(namespace: string, version: string, scope: string | null, ...parts: unknown[]): string {
  const normalised = parts
    .map((p) => (typeof p === "string" ? p.trim().toLowerCase().replace(/\s+/g, " ") : JSON.stringify(p)))
    .join("|");
  const hash = createHash("sha256").update(normalised).digest("hex").slice(0, 32);
  return `c:${namespace}:${version}:${scope ?? "public"}:${hash}`;
}
