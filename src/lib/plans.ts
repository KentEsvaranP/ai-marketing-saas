/**
 * Plan rules (Layers 4 & 9). Pure module: no imports, safe to unit test.
 * The org's plan is ALWAYS read from the database, never from the request.
 * Prices are suggestions; change freely. INR, billed monthly via Razorpay.
 */
export type Plan = "free" | "pro" | "agency";

export type AgentId =
  | "strategy" | "research" | "competitor" | "seo" | "content" | "social"
  | "ads" | "email" | "leads" | "analytics" | "automation" | "compliance" | "geo";

export interface PlanLimits {
  label: string;
  priceInr: number;
  requestsPerMinute: number;   // short-window rate limit per user
  dailyTokens: number;         // daily quota per organization
  maxTokensPerRun: number;     // hard budget for one agent run (all steps)
  modelTier: "fast" | "primary";
  agents: AgentId[] | "all";
  seats: number;
  campaignsPerDay: number;
}

const ALL = "all" as const;

export const PLANS: Record<Plan, PlanLimits> = {
  free: {
    label: "Starter (Free)",
    priceInr: 0,
    requestsPerMinute: 5,
    dailyTokens: 60_000,
    maxTokensPerRun: 20_000,
    modelTier: "fast",
    agents: ["strategy", "research", "seo", "content", "social", "compliance"],
    seats: 1,
    campaignsPerDay: 1
  },
  pro: {
    label: "Pro",
    priceInr: 2499,
    requestsPerMinute: 20,
    dailyTokens: 1_500_000,
    maxTokensPerRun: 150_000,
    modelTier: "primary",
    agents: ALL,
    seats: 3,
    campaignsPerDay: 20
  },
  agency: {
    label: "Agency",
    priceInr: 9999,
    requestsPerMinute: 60,
    dailyTokens: 6_000_000,
    maxTokensPerRun: 300_000,
    modelTier: "primary",
    agents: ALL,
    seats: 15,
    campaignsPerDay: 100
  }
};

export function planAllowsAgent(plan: Plan, agent: AgentId): boolean {
  const a = PLANS[plan].agents;
  return a === "all" || a.includes(agent);
}

export function isPlan(v: unknown): v is Plan {
  return v === "free" || v === "pro" || v === "agency";
}
