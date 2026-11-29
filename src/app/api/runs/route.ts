import { requireContext } from "@/lib/auth";
import { route } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** GET /api/runs?limit=20 – recent runs for the active workspace (RLS-scoped client). */
export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const limit = Math.min(100, Number(new URL(req.url).searchParams.get("limit")) || 20);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agent_runs")
    .select("id, agent_id, status, campaign_id, input, tokens_in, tokens_out, cost_inr, created_at, finished_at")
    .eq("org_id", ctx.orgId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return Response.json({ runs: data });
});
