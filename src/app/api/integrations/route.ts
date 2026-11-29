import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { badRequest, parseJson, route } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { saveIntegration, type Provider } from "@/lib/integrations";
import { isSafePublicUrl } from "@/lib/ssrf";

/** GET: which providers are connected (never returns secrets: column grants block them, Layer 8). */
export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const supabase = await createClient();
  const { data, error } = await supabase.from("integrations")
    .select("provider, config, updated_at").eq("org_id", ctx.orgId);
  if (error) throw error;
  return Response.json({ integrations: data });
});

/** Key-based integrations. Google uses OAuth (see ./google). */
const Body = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("tavily"), apiKey: z.string().min(10).max(200) }),
  z.object({ provider: z.literal("resend"), apiKey: z.string().min(10).max(200) }),
  z.object({ provider: z.literal("apollo"), apiKey: z.string().min(10).max(200) }),
  z.object({ provider: z.literal("voyage"), apiKey: z.string().min(10).max(200) }),
  z.object({ provider: z.literal("hubspot"), apiKey: z.string().min(10).max(300) }),
  z.object({ provider: z.literal("meta_ads"), adAccountId: z.string().regex(/^(act_)?\d{5,20}$/), accessToken: z.string().min(20).max(1000) }),
  z.object({ provider: z.literal("google_ads"), customerId: z.string().regex(/^\d{3}-?\d{3}-?\d{4}$/), loginCustomerId: z.string().regex(/^\d{3}-?\d{3}-?\d{4}$/).optional() }),
  z.object({ provider: z.literal("wordpress"), siteUrl: z.string().url(), username: z.string().min(1).max(100), appPassword: z.string().min(10).max(200) }),
  z.object({ provider: z.literal("n8n"), webhookBaseUrl: z.string().url(), signingSecret: z.string().min(16).max(200), allowedWorkflows: z.string().max(500).optional() }),
  z.object({ provider: z.literal("google"), gscSiteUrl: z.string().max(300).optional(), ga4PropertyId: z.string().regex(/^\d{5,15}$/).optional() })
]);

export const POST = route(async (req) => {
  const ctx = await requireContext(req, { roles: ["owner", "admin"] });
  const b = await parseJson(req, Body);
  const save = (config: Record<string, string>, secret?: unknown) =>
    saveIntegration(ctx.orgId, ctx.userId, b.provider as Provider, config, secret);

  switch (b.provider) {
    case "tavily": case "resend": case "apollo": case "voyage": case "hubspot":
      await save({ connected: "true" }, { apiKey: b.apiKey }); break;
    case "meta_ads":
      await save({ adAccountId: b.adAccountId.replace(/^act_/, "") }, { accessToken: b.accessToken }); break;
    case "google_ads":
      await save({ customerId: b.customerId, ...(b.loginCustomerId ? { loginCustomerId: b.loginCustomerId } : {}) }); break;
    case "wordpress": {
      const check = isSafePublicUrl(b.siteUrl);
      if (!check.ok || check.url.protocol !== "https:") throw badRequest("WordPress URL must be a public https:// address");
      await save({ siteUrl: check.url.origin }, { username: b.username, appPassword: b.appPassword }); break;
    }
    case "n8n": {
      const check = isSafePublicUrl(b.webhookBaseUrl);
      if (!check.ok || check.url.protocol !== "https:") throw badRequest("n8n webhook URL must be a public https:// address");
      await save({ webhookBaseUrl: b.webhookBaseUrl, allowedWorkflows: b.allowedWorkflows ?? "" }, { signingSecret: b.signingSecret }); break;
    }
    case "google": {
      // Only updates the non-secret ids; keeps the OAuth refresh token as is.
      const supabase = await createClient();
      const { data } = await supabase.from("integrations").select("config").eq("org_id", ctx.orgId).eq("provider", "google").maybeSingle();
      if (!data) throw badRequest("Connect Google first");
      await save({ ...(data.config as Record<string, string>), ...(b.gscSiteUrl ? { gscSiteUrl: b.gscSiteUrl } : {}), ...(b.ga4PropertyId ? { ga4PropertyId: b.ga4PropertyId } : {}) });
      break;
    }
  }
  return Response.json({ ok: true });
});
