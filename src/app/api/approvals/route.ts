import { requireContext } from "@/lib/auth";
import { route } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** GET /api/approvals?status=pending */
export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const status = new URL(req.url).searchParams.get("status") ?? "pending";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("approvals")
    .select("id, run_id, tool, summary, args, status, result, created_at, decided_at, agent_runs(agent_id)")
    .eq("org_id", ctx.orgId)
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return Response.json({ approvals: data });
});
