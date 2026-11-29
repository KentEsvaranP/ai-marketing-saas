import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { getIntegration } from "@/lib/integrations";
import { runComplianceRules } from "@/agents/compliance/rules";
import { fetchJson, notConnected, str, ToolError } from "./util";

type Kind = "blog" | "landing_page" | "ad_copy" | "social_post" | "email" | "other";
const KINDS: Kind[] = ["blog", "landing_page", "ad_copy", "social_post", "email", "other"];

/** Content, Social, Email Agents: save a draft into the workspace (internal write). */
export const saveContent: ToolDef<{ kind: Kind; title?: string; body: string; channel?: string }> = {
  name: "save_content",
  description: "Save a finished draft (blog, landing page, ad copy, social post, email) to the workspace content library as a DRAFT. Returns its id. Save each separate piece once.",
  input_schema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: KINDS },
      title: { type: "string" },
      body: { type: "string", description: "Markdown body" },
      channel: { type: "string", description: "e.g. linkedin, instagram, x, facebook, blog, newsletter" }
    },
    required: ["kind", "body"]
  },
  risk: "write",
  async run(a, ctx) {
    if (!KINDS.includes(a.kind)) throw new ToolError("Unknown content kind");
    const { data: brand } = await adminClient().from("brand_profiles")
      .select("banned_phrases, required_disclaimers").eq("org_id", ctx.orgId).maybeSingle();
    const review = runComplianceRules({
      text: str(a.body, 60_000), kind: a.kind, channel: a.channel,
      brand: { bannedPhrases: brand?.banned_phrases ?? [], requiredDisclaimers: brand?.required_disclaimers ?? [] }
    });
    const { data, error } = await adminClient().from("content_items").insert({
      org_id: ctx.orgId, run_id: ctx.runId, kind: a.kind, title: str(a.title, 300) || null,
      body: str(a.body, 60_000), channel: str(a.channel, 40) || null,
      status: "in_review", compliance_score: review.score, compliance_report: review
    }).select("id").single();
    if (error) throw error;
    return { ok: true, id: data.id, compliance: { score: review.score, verdict: review.verdict, findings: review.findings } };
  }
};

export const listContent: ToolDef<{ status?: string; limit?: number }> = {
  name: "list_content",
  description: "List recent content items in the workspace with id, kind, title, channel, status, compliance score and schedule.",
  input_schema: { type: "object", properties: { status: { type: "string" }, limit: { type: "integer", maximum: 50 } } },
  risk: "read",
  async run(a, ctx) {
    let q = adminClient().from("content_items")
      .select("id, kind, title, channel, status, compliance_score, scheduled_at, created_at")
      .eq("org_id", ctx.orgId).order("created_at", { ascending: false }).limit(Math.min(50, Number(a.limit) || 20));
    if (a.status) q = q.eq("status", a.status);
    const { data, error } = await q;
    if (error) throw error;
    return { ok: true, items: data };
  }
};

/** EXTERNAL ACTION: creates a DRAFT post on the customer's WordPress site (never publishes). */
export const wordpressCreateDraft: ToolDef<{ content_id: string }> = {
  name: "wordpress_create_draft",
  description: "Push a saved, compliance-approved content item to the connected WordPress site as a DRAFT post. Requires human approval.",
  input_schema: { type: "object", properties: { content_id: { type: "string" } }, required: ["content_id"] },
  risk: "external_action",
  summarize: (a) => `Create a WordPress draft from content item ${a.content_id}`,
  async run(a, ctx) {
    const integ = await getIntegration<{ username: string; appPassword: string }>(ctx.orgId, "wordpress");
    if (!integ?.secret || !integ.config.siteUrl) return notConnected("WordPress");
    const { data: item } = await adminClient().from("content_items")
      .select("title, body, compliance_report").eq("org_id", ctx.orgId).eq("id", a.content_id).single();
    if (!item) throw new ToolError("Content item not found");
    if ((item.compliance_report as { verdict?: string })?.verdict === "block") throw new ToolError("Content is blocked by compliance review");
    const auth = Buffer.from(`${integ.secret.username}:${integ.secret.appPassword}`).toString("base64");
    const site = integ.config.siteUrl.replace(/\/$/, "");
    if (!site.startsWith("https://")) throw new ToolError("WordPress site must use HTTPS");
    const post = await fetchJson<{ id: number; link: string }>(`${site}/wp-json/wp/v2/posts`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({ title: item.title ?? "Untitled", content: item.body, status: "draft" })
    });
    return { ok: true, wordpressPostId: post.id, link: post.link };
  }
};
