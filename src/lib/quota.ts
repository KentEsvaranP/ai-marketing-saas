import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/http";
import { PLANS, type Plan } from "@/lib/plans";

/** Layer 9: daily token quota per organization, counted from the usage ledger (Layer 3). */
export async function tokensUsedToday(orgId: string): Promise<number> {
  const { data, error } = await adminClient().rpc("org_tokens_today", { p_org: orgId });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function enforceDailyQuota(orgId: string, plan: Plan) {
  const used = await tokensUsedToday(orgId);
  const limit = PLANS[plan].dailyTokens;
  if (used >= limit) {
    throw new ApiError(
      429,
      plan === "free"
        ? "You have used today's free AI allowance. Upgrade to Pro for more, or come back tomorrow."
        : "Your workspace reached today's AI allowance. It resets at midnight IST.",
      { "Retry-After": String(secondsUntilIstMidnight()) }
    );
  }
  return { used, limit, remaining: limit - used };
}

function secondsUntilIstMidnight(): number {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  const next = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1) - 5.5 * 3600_000;
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}
