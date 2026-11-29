import { requireContext } from "@/lib/auth";
import { notFound, route } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** GET /api/runs/:id – run, its events (for replay) and approvals. RLS enforces tenancy. */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params;
  const ctx = await requireContext(req);
  const supabase = await createClient();
  const { data: run } = await supabase.from("agent_runs").select("*").eq("id", id).eq("org_id", ctx.orgId).maybeSingle();
  if (!run) throw notFound("Run not found");
  const [{ data: events }, { data: approvals }] = await Promise.all([
    supabase.from("run_events").select("id, type, payload, created_at").eq("run_id", id).order("id").limit(2000),
    supabase.from("approvals").select("id, tool, summary, status, args, result, created_at").eq("run_id", id)
  ]);
  return Response.json({ run, events, approvals });
});
