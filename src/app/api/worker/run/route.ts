import { verifyQstash } from "@/lib/queue";
import { executeRun } from "@/agents/runner";
import { log } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 800;

/** Queue worker (Layer 6). Only QStash-signed requests are accepted (Layer 2). */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifyQstash(req, raw))) return new Response("Invalid signature", { status: 401 });

  let runId: string | undefined;
  try {
    runId = (JSON.parse(raw) as { runId?: string }).runId;
  } catch {
    return new Response("Bad body", { status: 400 });
  }
  if (!runId || !/^[0-9a-f-]{36}$/i.test(runId)) return new Response("Bad runId", { status: 400 });

  log.info("worker_run_start", { runId });
  await executeRun(runId); // idempotent: a retried message for a claimed run is a no-op
  return Response.json({ ok: true });
}
