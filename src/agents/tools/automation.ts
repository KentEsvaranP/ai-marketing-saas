import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { getIntegration } from "@/lib/integrations";
import { signHmacSha256 } from "@/lib/crypto";
import { notConnected, str, ToolError } from "./util";

/**
 * Marketing Automation & Social Agents: n8n is the workflow engine.
 * Every call is HMAC-signed so the customer's n8n can verify it came from us (Layer 2).
 */
async function callN8n(orgId: string, workflow: string, payload: unknown) {
  const integ = await getIntegration<{ signingSecret: string }>(orgId, "n8n");
  const url = integ?.config.webhookBaseUrl;
  if (!url || !integ?.secret?.signingSecret) return notConnected("n8n automation");
  if (!/^https:\/\//.test(url)) throw new ToolError("n8n webhook must use HTTPS");
  const allowed = (integ.config.allowedWorkflows ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(workflow)) throw new ToolError(`Workflow "${workflow}" is not in this workspace's allow-list`);
  const body = JSON.stringify({ workflow, payload, sentAt: new Date().toISOString() });
  const res = await fetch(`${url.replace(/\/$/, "")}/${encodeURIComponent(workflow)}`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", "X-MarketPilot-Signature": signHmacSha256(body, integ.secret.signingSecret) },
    body
  });
  if (!res.ok) throw new ToolError(`n8n returned ${res.status}`);
  return { ok: true, status: res.status, response: (await res.text()).slice(0, 1000) };
}

/** EXTERNAL ACTION: trigger a named n8n workflow. */
export const triggerWorkflow: ToolDef<{ workflow: string; payload: Record<string, unknown>; purpose: string }> = {
  name: "trigger_n8n_workflow",
  description: "Trigger a named workflow in the workspace's n8n (e.g. 'crm-sync', 'lead-nurture', 'weekly-report'). Requires human approval.",
  input_schema: {
    type: "object",
    properties: {
      workflow: { type: "string", pattern: "^[a-z0-9-]{2,60}$" },
      payload: { type: "object" },
      purpose: { type: "string" }
    },
    required: ["workflow", "payload", "purpose"]
  },
  risk: "external_action",
  summarize: (a) => `Run n8n workflow "${a.workflow}": ${a.purpose}`,
  run: (a, ctx) => callN8n(ctx.orgId, str(a.workflow, 60), a.payload ?? {})
};

/** EXTERNAL ACTION: publish/schedule a social post through the n8n "social-publish" workflow. */
export const scheduleSocialPost: ToolDef<{ content_id: string; platform: string; publish_at: string }> = {
  name: "schedule_social_post",
  description: "Schedule a saved social_post content item on a platform (linkedin, instagram, facebook, x) at an ISO time (IST if no offset). Requires human approval.",
  input_schema: {
    type: "object",
    properties: {
      content_id: { type: "string" },
      platform: { type: "string", enum: ["linkedin", "instagram", "facebook", "x"] },
      publish_at: { type: "string", description: "ISO 8601, e.g. 2026-12-02T10:30:00+05:30" }
    },
    required: ["content_id", "platform", "publish_at"]
  },
  risk: "external_action",
  summarize: (a) => `Schedule post ${a.content_id} on ${a.platform} at ${a.publish_at}`,
  async run(a, ctx) {
    const when = new Date(a.publish_at);
    if (isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) throw new ToolError("publish_at must be a future time");
    const db = adminClient();
    const { data: item } = await db.from("content_items").select("body, compliance_report, kind")
      .eq("org_id", ctx.orgId).eq("id", a.content_id).single();
    if (!item || item.kind !== "social_post") throw new ToolError("Social post not found");
    if ((item.compliance_report as { verdict?: string })?.verdict === "block") throw new ToolError("Blocked by compliance review");
    const result = await callN8n(ctx.orgId, "social-publish", { platform: a.platform, publishAt: when.toISOString(), text: item.body, contentId: a.content_id });
    if ((result as { ok: boolean }).ok) {
      await db.from("content_items").update({ status: "scheduled", scheduled_at: when.toISOString(), channel: a.platform })
        .eq("org_id", ctx.orgId).eq("id", a.content_id);
    }
    return result;
  }
};

/** Internal write: put an approved draft on the content calendar (no external effect). */
export const scheduleContent: ToolDef<{ content_id: string; scheduled_at: string }> = {
  name: "schedule_content",
  description: "Put a content item on the workspace content calendar at a date/time (internal only; publishing happens separately).",
  input_schema: { type: "object", properties: { content_id: { type: "string" }, scheduled_at: { type: "string" } }, required: ["content_id", "scheduled_at"] },
  risk: "write",
  async run(a, ctx) {
    const when = new Date(a.scheduled_at);
    if (isNaN(when.getTime())) throw new ToolError("Invalid date");
    const { error } = await adminClient().from("content_items").update({ scheduled_at: when.toISOString() })
      .eq("org_id", ctx.orgId).eq("id", a.content_id);
    if (error) throw error;
    return { ok: true };
  }
};
