import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { ApiError, clientIp, forbidden, notFound, parseJson, route } from "@/lib/http";
import { enforceRateLimits } from "@/lib/ratelimit";
import { enforceDailyQuota } from "@/lib/quota";
import { planAllowsAgent } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import { enqueueRun } from "@/lib/queue";
import { agentCard } from "@/agents/catalog";
import { executeRun } from "@/agents/runner";
import type { AgentId } from "@/agents/types";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/agents/:agent/run
 * Order matters (Layers 2, 4, 9): auth -> rate limit -> plan check -> quota -> validate -> run.
 * mode "stream" (default): Server-Sent Events, tokens appear as they are generated (Layer 1).
 * mode "background": queued (Layer 6), returns 202 + runId; progress via Realtime.
 */
export const POST = route<{ params: Promise<{ agent: string }> }>(async (req, { params }) => {
  const { agent } = await params;
  const card = agentCard(agent);
  if (!card) throw notFound("Unknown agent");

  const ctx = await requireContext(req);
  await enforceRateLimits({ userId: ctx.userId, ip: clientIp(req), plan: ctx.plan });
  if (!planAllowsAgent(ctx.plan, card.id)) throw forbidden(`${card.name} is available on Pro and Agency plans.`);
  await enforceDailyQuota(ctx.orgId, ctx.plan);

  // Build the validator from the agent's own form definition: required fields + max lengths.
  const fields: Record<string, z.ZodTypeAny> = {};
  for (const f of card.inputFields) {
    let s: z.ZodTypeAny = f.required
      ? z.string().trim().min(1, "Required").max(f.maxLength ?? 500)
      : z.string().trim().max(f.maxLength ?? 500);
    if (f.options) s = s.refine((v) => v === "" || f.options!.includes(v as string), "Not an allowed option");
    fields[f.name] = f.required ? s : s.optional().default("");
  }
  const schema = z.object({ input: z.object(fields).strict(), mode: z.enum(["stream", "background"]).default("stream") });
  const body = await parseJson(req, schema);

  const { data: run, error } = await adminClient().from("agent_runs").insert({
    org_id: ctx.orgId, user_id: ctx.userId, agent_id: card.id as AgentId, input: body.input, request_id: ctx.requestId
  }).select("id").single();
  if (error || !run) throw new ApiError(500, "Could not start the run");

  if (body.mode === "background") {
    await enqueueRun(run.id);
    return Response.json({ runId: run.id, status: "queued" }, { status: 202 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      send({ type: "run", payload: { runId: run.id } });
      const heartbeat = setInterval(() => controller.enqueue(encoder.encode(": ping\n\n")), 15_000);
      try {
        await executeRun(run.id, (e) => send(e));
      } finally {
        clearInterval(heartbeat);
        send({ type: "done", payload: { runId: run.id } });
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
});
