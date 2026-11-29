import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { runComplianceRules } from "@/agents/compliance/rules";
import { str } from "./util";

/** Compliance & Quality Agent: deterministic rules check on any text. */
export const checkCompliance: ToolDef<{ text: string; kind?: string; channel?: string }> = {
  name: "check_compliance",
  description: "Run the deterministic compliance rules (claims, unsourced stats, personal data, brand banned phrases, required disclaimers, unsubscribe, platform limits) on a piece of marketing text.",
  input_schema: {
    type: "object",
    properties: {
      text: { type: "string" },
      kind: { type: "string", enum: ["blog", "landing_page", "ad_copy", "social_post", "email", "other"] },
      channel: { type: "string" }
    },
    required: ["text"]
  },
  risk: "read",
  async run(a, ctx) {
    const { data: brand } = await adminClient().from("brand_profiles")
      .select("banned_phrases, required_disclaimers").eq("org_id", ctx.orgId).maybeSingle();
    return {
      ok: true,
      ...runComplianceRules({
        text: str(a.text, 60_000),
        kind: a.kind as never,
        channel: a.channel,
        brand: { bannedPhrases: brand?.banned_phrases ?? [], requiredDisclaimers: brand?.required_disclaimers ?? [] }
      })
    };
  }
};
