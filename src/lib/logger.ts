/**
 * Structured JSON logging with redaction (Layer 12).
 * Never logs API keys, tokens, passwords, card or Aadhaar numbers.
 */
type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY = /pass(word)?|secret|token|api[_-]?key|authorization|cookie|ciphertext/i;
const PATTERNS: [RegExp, string][] = [
  [/sk-[A-Za-z0-9_\-]{10,}/g, "sk-***"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card?]"],
  [/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[aadhaar?]"],
  [/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer ***"]
];

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (typeof value === "string") {
    let s = value;
    for (const [re, rep] of PATTERNS) s = s.replace(re, rep);
    return s.length > 4000 ? s.slice(0, 4000) + "…[truncated]" : s;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY.test(k) ? "***" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

const min = ORDER[(process.env.LOG_LEVEL as Level) || "info"] ?? 20;

function write(level: Level, event: string, fields: Record<string, unknown> = {}) {
  if (ORDER[level] < min) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...(redact(fields) as object) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  debug: (e: string, f?: Record<string, unknown>) => write("debug", e, f),
  info: (e: string, f?: Record<string, unknown>) => write("info", e, f),
  warn: (e: string, f?: Record<string, unknown>) => write("warn", e, f),
  error: (e: string, f?: Record<string, unknown>) => write("error", e, f)
};
