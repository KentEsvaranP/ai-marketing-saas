import "server-only";
import { Client, Receiver } from "@upstash/qstash";
import { env } from "@/lib/env";

/**
 * Layer 6: long agent runs and multi-agent campaigns go to a queue, not a web request.
 * The API returns 202 immediately; the worker endpoint does the heavy work.
 */
export async function enqueueRun(runId: string) {
  if (!env.qstashToken()) {
    // Dev fallback: call the worker directly (no retries).
    void fetch(`${env.appUrl()}/api/worker/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-dev-worker": "1" },
      body: JSON.stringify({ runId })
    });
    return;
  }
  const qstash = new Client({ token: env.qstashToken() });
  await qstash.publishJSON({
    url: `${env.appUrl()}/api/worker/run`,
    body: { runId },
    retries: 3,
    // Same runId never processed twice concurrently
    deduplicationId: runId
  });
}

/** Verifies the request really came from QStash (Layer 2: never trust a bare webhook). */
export async function verifyQstash(req: Request, rawBody: string): Promise<boolean> {
  if (!env.isProd && !env.qstashToken() && req.headers.get("x-dev-worker") === "1") return true;
  const signature = req.headers.get("upstash-signature");
  if (!signature) return false;
  const receiver = new Receiver({
    currentSigningKey: env.qstashCurrentKey(),
    nextSigningKey: env.qstashNextKey()
  });
  try {
    return await receiver.verify({ signature, body: rawBody, url: `${env.appUrl()}/api/worker/run` });
  } catch {
    return false;
  }
}
