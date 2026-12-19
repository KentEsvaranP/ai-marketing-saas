import "server-only";
import type { ToolDef } from "@/agents/types";
import { env } from "@/lib/env";
import { getIntegration, googleAccessToken } from "@/lib/integrations";
import { clampDays, dateRange, fetchJson, notConnected, ToolError } from "./util";

const MAX_DAILY_BUDGET_INR = 100_000; // hard safety ceiling per change

async function googleAdsHeaders(orgId: string) {
  const token = await googleAccessToken(orgId);
  const integ = await getIntegration(orgId, "google_ads");
  const customerId = integ?.config.customerId?.replace(/-/g, "");
  if (!token || !customerId || !env.googleAdsDevToken()) return null;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "developer-token": env.googleAdsDevToken(),
    "Content-Type": "application/json"
  };
  if (integ?.config.loginCustomerId) headers["login-customer-id"] = integ.config.loginCustomerId.replace(/-/g, "");
  return { headers, customerId, base: `https://googleads.googleapis.com/${env.googleAdsVersion()}/customers/${customerId}` };
}

/** Paid Advertising & Analytics Agents: Google Ads campaign performance via GAQL. */
/** Subset of a Google Ads searchStream row we read (numeric fields arrive as strings). */
interface GoogleAdsRow {
  campaign?: { id?: string; name?: string; status?: string; campaignBudget?: string };
  campaignBudget?: { amountMicros?: string | number };
  metrics?: {
    impressions?: string | number; clicks?: string | number; costMicros?: string | number;
    conversions?: string | number; conversionsValue?: string | number;
  };
}

export const googleAdsPerformance: ToolDef<{ days?: number }> = {
  name: "google_ads_campaign_performance",
  description: "Google Ads campaign metrics for the last N days: impressions, clicks, cost (INR), conversions, conversion value, daily budget and budget resource name.",
  input_schema: { type: "object", properties: { days: { type: "integer" } } },
  risk: "read",
  async run(args, ctx) {
    const g = await googleAdsHeaders(ctx.orgId);
    if (!g) return notConnected("Google Ads");
    const { start, end } = dateRange(clampDays(args.days, 30, 90));
    const query = `SELECT campaign.id, campaign.name, campaign.status, campaign.campaign_budget,
      campaign_budget.amount_micros, metrics.impressions, metrics.clicks, metrics.cost_micros,
      metrics.conversions, metrics.conversions_value
      FROM campaign WHERE segments.date BETWEEN '${start}' AND '${end}' AND campaign.status != 'REMOVED'`;
    const chunks = await fetchJson<{ results?: GoogleAdsRow[] }[]>(`${g.base}/googleAds:searchStream`, {
      method: "POST", headers: g.headers, body: JSON.stringify({ query })
    });
    const rows = chunks.flatMap((c) => c.results ?? []).map((r) => {
      const cost = Number(r.metrics?.costMicros ?? 0) / 1e6;
      const conv = Number(r.metrics?.conversions ?? 0);
      return {
        campaignId: r.campaign?.id, name: r.campaign?.name, status: r.campaign?.status,
        budgetResource: r.campaign?.campaignBudget,
        dailyBudgetInr: Number(r.campaignBudget?.amountMicros ?? 0) / 1e6,
        impressions: Number(r.metrics?.impressions ?? 0), clicks: Number(r.metrics?.clicks ?? 0),
        costInr: +cost.toFixed(2), conversions: conv,
        conversionValueInr: Number(r.metrics?.conversionsValue ?? 0),
        cpaInr: conv ? +(cost / conv).toFixed(2) : null
      };
    });
    return { ok: true, start, end, currencyNote: "Assumes the account currency is INR", campaigns: rows };
  }
};

/** Paid Advertising & Analytics Agents: Meta (Facebook/Instagram) campaign insights. */
export const metaAdsInsights: ToolDef<{ days?: number; level?: "campaign" | "adset" }> = {
  name: "meta_ads_insights",
  description: "Meta Ads insights per campaign or ad set: spend, impressions, clicks, CTR, CPC, actions.",
  input_schema: { type: "object", properties: { days: { type: "integer" }, level: { type: "string", enum: ["campaign", "adset"] } } },
  risk: "read",
  async run(args, ctx) {
    const integ = await getIntegration<{ accessToken: string }>(ctx.orgId, "meta_ads");
    const account = integ?.config.adAccountId?.replace(/^act_/, "");
    if (!integ?.secret?.accessToken || !account) return notConnected("Meta Ads");
    const { start, end } = dateRange(clampDays(args.days, 30, 90));
    const level = args.level === "adset" ? "adset" : "campaign";
    const params = new URLSearchParams({
      level,
      fields: "campaign_id,campaign_name,adset_id,adset_name,spend,impressions,clicks,ctr,cpc,actions",
      time_range: JSON.stringify({ since: start, until: end }),
      limit: "100"
    });
    const j = await fetchJson<{ data: Record<string, unknown>[] }>(
      `https://graph.facebook.com/${env.metaGraphVersion()}/act_${account}/insights?${params}`,
      { headers: { Authorization: `Bearer ${integ.secret.accessToken}` } }
    );
    return { ok: true, start, end, level, rows: j.data };
  }
};

type BudgetArgs = {
  platform: "google_ads" | "meta_ads";
  target_id: string;
  current_daily_budget_inr: number;
  new_daily_budget_inr: number;
  reason: string;
};

/**
 * EXTERNAL ACTION: changes real ad spend. The model can only PROPOSE this;
 * it executes after a human approves it on the Approvals screen.
 */
export const proposeBudgetChange: ToolDef<BudgetArgs> = {
  name: "propose_budget_change",
  description: "Propose a daily budget change for a Google Ads campaign budget (target_id = budgetResource) or a Meta ad set/campaign (target_id = id). Requires human approval before it runs.",
  input_schema: {
    type: "object",
    properties: {
      platform: { type: "string", enum: ["google_ads", "meta_ads"] },
      target_id: { type: "string" },
      current_daily_budget_inr: { type: "number" },
      new_daily_budget_inr: { type: "number" },
      reason: { type: "string" }
    },
    required: ["platform", "target_id", "current_daily_budget_inr", "new_daily_budget_inr", "reason"]
  },
  risk: "external_action",
  summarize: (a) => `${a.platform === "google_ads" ? "Google Ads" : "Meta"} budget ${a.target_id}: ₹${a.current_daily_budget_inr}/day → ₹${a.new_daily_budget_inr}/day. ${a.reason}`,
  async run(a, ctx) {
    const amount = Number(a.new_daily_budget_inr);
    if (!(amount > 0) || amount > MAX_DAILY_BUDGET_INR) throw new ToolError(`Budget must be between ₹1 and ₹${MAX_DAILY_BUDGET_INR}/day`);
    if (a.platform === "google_ads") {
      const g = await googleAdsHeaders(ctx.orgId);
      if (!g) throw new ToolError("Google Ads not connected");
      if (!a.target_id.startsWith(`customers/${g.customerId}/campaignBudgets/`)) throw new ToolError("Budget does not belong to the connected account");
      return fetchJson(`${g.base}/campaignBudgets:mutate`, {
        method: "POST",
        headers: g.headers,
        body: JSON.stringify({
          operations: [{ update: { resourceName: a.target_id, amountMicros: String(Math.round(amount * 1e6)) }, updateMask: "amount_micros" }]
        })
      });
    }
    const integ = await getIntegration<{ accessToken: string }>(ctx.orgId, "meta_ads");
    if (!integ?.secret?.accessToken) throw new ToolError("Meta Ads not connected");
    return fetchJson(`https://graph.facebook.com/${env.metaGraphVersion()}/${encodeURIComponent(a.target_id)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${integ.secret.accessToken}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ daily_budget: String(Math.round(amount * 100)) }) // minor units (paise)
    });
  }
};
