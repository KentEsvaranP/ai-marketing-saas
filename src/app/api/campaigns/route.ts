import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { clientIp, parseJson, route } from "@/lib/http";
import { enforceRateLimits } from "@/lib/ratelimit";
import { enforceDailyQuota } from "@/lib/quota";
import { createClient } from "@/lib/supabase/server";
import { planAndStartCampaign } from "@/agents/orchestrator";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ goal: z.string().trim().min(10, "Describe the goal in a sentence or two").max(3000) });

/** POST /api/campaigns – one goal in, a multi-agent plan out, executed via the queue. */
export const POST = route(async (req) => {
  const ctx = await requireContext(req);
  await enforceRateLimits({ userId: ctx.userId, ip: clientIp(req), plan: ctx.plan });
  await enforceDailyQuota(ctx.orgId, ctx.plan);
  const { goal } = await parseJson(req, Body);
  const result = await planAndStartCampaign({ orgId: ctx.orgId, userId: ctx.userId, plan: ctx.plan, goal, requestId: ctx.requestId });
  return Response.json(result, { status: 202 });
});

export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, name, goal, status, plan, created_at, agent_runs(id, agent_id, status, created_at)")
    .eq("org_id", ctx.orgId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return Response.json({ campaigns: data });
});
