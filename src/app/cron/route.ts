import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Daily database query so the Supabase Free project never counts as inactive. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { count, error } = await adminClient()
    .from("organizations")
    .select("id", { count: "exact", head: true });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, workspaces: count, at: new Date().toISOString() });
}