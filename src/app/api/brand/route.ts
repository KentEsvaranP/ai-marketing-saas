import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { parseJson, route } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

const list = z.array(z.string().trim().min(1).max(200)).max(30).default([]);
const Body = z.object({
  brand_name: z.string().trim().max(120).optional(),
  website: z.string().trim().url().max(300).optional().or(z.literal("")),
  industry: z.string().trim().max(120).optional(),
  target_audience: z.string().trim().max(1500).optional(),
  voice: z.string().trim().max(600).optional(),
  value_props: list,
  banned_phrases: list,
  required_disclaimers: list
});

export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const supabase = await createClient();
  const { data } = await supabase.from("brand_profiles").select("*").eq("org_id", ctx.orgId).maybeSingle();
  return Response.json({ brand: data, role: ctx.role, plan: ctx.plan });
});

/** RLS policy "admins write brand" enforces the role inside the database too. */
export const PUT = route(async (req) => {
  const ctx = await requireContext(req, { roles: ["owner", "admin"] });
  const body = await parseJson(req, Body);
  const supabase = await createClient();
  const { error } = await supabase.from("brand_profiles")
    .upsert({ org_id: ctx.orgId, ...body, updated_at: new Date().toISOString() }, { onConflict: "org_id" });
  if (error) throw error;
  return Response.json({ ok: true });
});
