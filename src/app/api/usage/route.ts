import { requireContext } from "@/lib/auth";
import { route } from "@/lib/http";
import { tokensUsedToday } from "@/lib/quota";
import { PLANS } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

/** GET /api/usage – today's quota + 30-day cost by agent (Layers 9 & 12). */
export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [used, { data: events }] = await Promise.all([
    tokensUsedToday(ctx.orgId),
    supabase.from("usage_events").select("agent_id, tokens_in, tokens_out, cost_inr, created_at")
      .eq("org_id", ctx.orgId).gte("created_at", since).limit(10_000)
  ]);
  const byAgent: Record<string, { tokens: number; costInr: number; calls: number }> = {};
  for (const e of events ?? []) {
    const k = e.agent_id ?? "other";
    byAgent[k] ??= { tokens: 0, costInr: 0, calls: 0 };
    byAgent[k].tokens += e.tokens_in + e.tokens_out;
    byAgent[k].costInr += Number(e.cost_inr);
    byAgent[k].calls += 1;
  }
  return Response.json({
    plan: ctx.plan, role: ctx.role, limits: PLANS[ctx.plan],
    today: { used, limit: PLANS[ctx.plan].dailyTokens },
    last30Days: byAgent
  });
});
