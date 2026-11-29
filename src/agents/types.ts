import type { AgentId, Plan } from "@/lib/plans";

export type { AgentId };

export interface ToolContext {
  orgId: string;
  userId: string;
  runId: string;
  plan: Plan;
  requestId: string;
}

/**
 * Risk tiers drive the human-in-the-loop rule (Layer 8):
 *  - read:  safe lookups, run automatically
 *  - write: changes inside OUR database only (drafts, leads), run automatically
 *  - external_action: sends, publishes, spends or triggers something outside the
 *    platform. NEVER executed by the model directly: an approval is created and a
 *    human runs it from the Approvals screen.
 */
export type ToolRisk = "read" | "write" | "external_action";

export interface ToolDef<A = Record<string, unknown>> {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  risk: ToolRisk;
  /** One-line human summary shown on the approval card. */
  summarize?: (args: A) => string;
  run: (args: A, ctx: ToolContext) => Promise<unknown>;
}

export interface InputField {
  name: string;
  label: string;
  type: "text" | "textarea" | "url" | "select";
  placeholder?: string;
  required?: boolean;
  options?: string[];
  maxLength?: number;
}

/** Server-only half of an agent (prompt + tool allow-list + limits). Public half: catalog.ts */
export interface AgentDef {
  id: AgentId;
  promptVersion: string;
  instructions: string;
  tools: string[];
  /** Content agents get an automatic Compliance & Quality review of their output. */
  reviewOutput?: { kind: "blog" | "landing_page" | "ad_copy" | "social_post" | "email" | "other" };
  maxSteps: number;
  maxOutputTokens: number;
}
