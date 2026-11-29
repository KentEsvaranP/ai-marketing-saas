import "server-only";

export class ToolError extends Error {}

/** Tools never hang a run: hard timeout on every outbound call. */
export async function fetchJson<T = unknown>(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  if (!res.ok) throw new ToolError(`${new URL(url).hostname} returned ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export const notConnected = (what: string) => ({
  ok: false,
  error: `${what} is not connected for this workspace. Ask the user to connect it under Settings → Integrations, and continue with what you can do without it.`
});

export function clampDays(days: unknown, def = 28, max = 365): number {
  const n = Number(days);
  return Number.isFinite(n) ? Math.min(max, Math.max(1, Math.round(n))) : def;
}

export function dateRange(days: number): { start: string; end: string } {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400_000);
  const f = (d: Date) => d.toISOString().slice(0, 10);
  return { start: f(start), end: f(end) };
}

export const str = (v: unknown, max = 2000) => String(v ?? "").slice(0, max);
