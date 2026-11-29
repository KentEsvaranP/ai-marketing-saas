import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { apiKeyFor } from "@/lib/integrations";
import { env } from "@/lib/env";
import { runComplianceRules } from "@/agents/compliance/rules";
import { fetchJson, notConnected, ToolError } from "./util";

type SendArgs = { content_id: string; subject: string; recipients: string[]; audience_note?: string };

/**
 * EXTERNAL ACTION: sends real email via Resend batch API. Only after human approval.
 * Re-checks compliance at execution time (the draft may have been edited).
 */
export const sendEmailCampaign: ToolDef<SendArgs> = {
  name: "send_email_campaign",
  description: "Send a saved email content item to a list of opted-in recipient addresses (max 100 per call). Requires human approval. Only use addresses that came from the CRM with marketing consent.",
  input_schema: {
    type: "object",
    properties: {
      content_id: { type: "string" },
      subject: { type: "string", maxLength: 150 },
      recipients: { type: "array", items: { type: "string" }, maxItems: 100 },
      audience_note: { type: "string", description: "Which segment this is and why" }
    },
    required: ["content_id", "subject", "recipients"]
  },
  risk: "external_action",
  summarize: (a) => `Send "${a.subject}" to ${a.recipients?.length ?? 0} recipients${a.audience_note ? ` (${a.audience_note})` : ""}`,
  async run(a, ctx) {
    const key = await apiKeyFor(ctx.orgId, "resend");
    if (!key) return notConnected("Email sending (Resend)");
    let recipients = [...new Set((a.recipients ?? []).map((r) => r.trim().toLowerCase()))]
      .filter((r) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r)).slice(0, 100);
    const { data: suppressed } = await adminClient().from("email_suppressions").select("email")
      .eq("org_id", ctx.orgId).in("email", recipients.length ? recipients : ["-"]);
    const blocked = new Set((suppressed ?? []).map((s) => s.email));
    recipients = recipients.filter((r) => !blocked.has(r));
    if (!recipients.length) throw new ToolError("No valid, subscribed recipients");
    const { data: item } = await adminClient().from("content_items").select("body, kind")
      .eq("org_id", ctx.orgId).eq("id", a.content_id).single();
    if (!item || item.kind !== "email") throw new ToolError("Email content item not found");
    const review = runComplianceRules({ text: item.body, kind: "email" });
    if (review.verdict === "block") throw new ToolError(`Blocked by compliance: ${review.findings.map((f) => f.message).join("; ")}`);

    const res = await fetchJson<{ data: { id: string }[] }>("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(recipients.map((to) => ({
        from: env.emailFrom(), to: [to], subject: a.subject.slice(0, 150), text: item.body,
        headers: { "List-Unsubscribe": `<${env.appUrl()}/unsubscribe?o=${ctx.orgId}>` }
      })))
    });
    await adminClient().from("content_items").update({ status: "published" }).eq("org_id", ctx.orgId).eq("id", a.content_id);
    return { ok: true, sent: res.data?.length ?? 0 };
  }
};
