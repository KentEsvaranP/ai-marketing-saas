import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { cached } from "@/lib/cache";
import { cacheKey } from "@/lib/cacheKey";
import { log } from "@/lib/logger";
import { ga4RunReport } from "@/agents/tools/google";
import { googleAdsPerformance, metaAdsInsights } from "@/agents/tools/ads";
import type { ToolContext } from "@/agents/types";
import type { Plan } from "@/lib/plans";

/**
 * Overview dashboard data (Layers 3, 10, 12).
 * LIVE when GA4 / Google Ads / Meta are connected; otherwise clearly-labelled SAMPLE data
 * so a new workspace still sees what the dashboard will look like.
 */
export interface Kpi { key: "visitors" | "conversions" | "revenue" | "roi"; label: string; value: number | null; changePct: number | null; series: number[] }
export interface CampaignRow { platform: "google_ads" | "meta_ads" | "instagram" | "email"; name: string; status: "active" | "paused"; amountInr: number; changePct: number | null; share: number }
export interface DashboardData {
  source: "live" | "sample";
  connected: { ga4: boolean; googleAds: boolean; metaAds: boolean };
  range: { start: string; end: string };
  kpis: Kpi[];
  trend: { labels: string[]; visitors: number[]; revenue: number[] };
  campaigns: CampaignRow[];
  audience: { label: string; value: number; color: string }[];
}

const COLORS = { new: "#3b82f6", returning: "#8b5cf6", loyal: "#e879f9" };
const pct = (cur: number, prev: number) => (prev > 0 ? +(((cur - prev) / prev) * 100).toFixed(1) : null);
const dayLabel = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function lastDays(n: number): Date[] {
  const out: Date[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) out.push(new Date(today.getTime() - i * 86400_000));
  return out;
}

export function sampleDashboard(): DashboardData {
  const days = lastDays(7);
  const visitors = [12400, 14100, 16800, 15200, 19300, 21600, 29200];
  const revenue = [8.6, 9.8, 12.1, 11.4, 14.9, 16.2, 23.3].map((v) => Math.round(v * 100_000) / 1); // ₹
  const conv = [820, 960, 1150, 1080, 1290, 1460, 1880];
  const roi = [290, 310, 335, 322, 350, 362, 385];
  return {
    source: "sample",
    connected: { ga4: false, googleAds: false, metaAds: false },
    range: { start: days[0].toISOString().slice(0, 10), end: days[6].toISOString().slice(0, 10) },
    kpis: [
      { key: "visitors", label: "Total visitors", value: visitors.reduce((a, b) => a + b, 0), changePct: 18.2, series: visitors },
      { key: "conversions", label: "Conversions", value: conv.reduce((a, b) => a + b, 0), changePct: 24.6, series: conv },
      { key: "revenue", label: "Revenue", value: revenue.reduce((a, b) => a + b, 0), changePct: 32.7, series: revenue },
      { key: "roi", label: "ROI", value: 385, changePct: 28.1, series: roi }
    ],
    trend: { labels: days.map(dayLabel), visitors, revenue },
    campaigns: [
      { platform: "meta_ads", name: "Facebook Ads: Diwali Sale", status: "active", amountInr: 2_050_000, changePct: 32.4, share: 0.78 },
      { platform: "instagram", name: "Instagram: Product Launch", status: "active", amountInr: 1_560_000, changePct: 28.1, share: 0.6 },
      { platform: "google_ads", name: "Google Ads: Search Campaign", status: "active", amountInr: 1_320_000, changePct: 21.7, share: 0.5 },
      { platform: "email", name: "Email: Monthly Newsletter", status: "paused", amountInr: 600_000, changePct: 12.3, share: 0.24 }
    ],
    audience: [
      { label: "New users", value: 72, color: COLORS.new },
      { label: "Returning users", value: 20, color: COLORS.returning },
      { label: "Loyal users", value: 8, color: COLORS.loyal }
    ]
  };
}

type Ga4 = { ok: boolean; rows?: { dims: string[]; values: number[] }[] };

async function liveDashboard(ctx: ToolContext): Promise<DashboardData | null> {
  const [daily, audience, gAds, mAds] = await Promise.all([
    ga4RunReport.run({ days: 14, metrics: ["totalUsers", "keyEvents", "purchaseRevenue"], dimensions: ["date"], limit: 30 }, ctx).catch(() => null) as Promise<Ga4 | null>,
    ga4RunReport.run({ days: 7, metrics: ["totalUsers"], dimensions: ["newVsReturning"], limit: 5 }, ctx).catch(() => null) as Promise<Ga4 | null>,
    googleAdsPerformance.run({ days: 7 }, ctx).catch(() => null) as Promise<{ ok: boolean; campaigns?: { name: string; status: string; costInr: number; conversionValueInr: number }[] } | null>,
    metaAdsInsights.run({ days: 7 }, ctx).catch(() => null) as Promise<{ ok: boolean; rows?: { campaign_name?: string; spend?: string }[] } | null>
  ]);

  const connected = { ga4: !!daily?.ok, googleAds: !!gAds?.ok, metaAds: !!mAds?.ok };
  if (!connected.ga4 && !connected.googleAds && !connected.metaAds) return null;

  const base = sampleDashboard();
  const out: DashboardData = { ...base, source: "live", connected };

  if (connected.ga4 && daily?.rows?.length) {
    const byDate = new Map(daily.rows.map((r) => [r.dims[0], r.values]));
    const days14 = lastDays(14).map((d) => d.toISOString().slice(0, 10).replace(/-/g, ""));
    const row = (d: string) => byDate.get(d) ?? [0, 0, 0];
    const prev = days14.slice(0, 7).map(row), cur = days14.slice(7).map(row);
    const sum = (rows: number[][], i: number) => rows.reduce((s, r) => s + (r[i] ?? 0), 0);
    out.trend = {
      labels: lastDays(7).map(dayLabel),
      visitors: cur.map((r) => r[0]),
      revenue: cur.map((r) => r[2])
    };
    out.range = { start: lastDays(7)[0].toISOString().slice(0, 10), end: new Date().toISOString().slice(0, 10) };
    const spend = (gAds?.campaigns ?? []).reduce((s, c) => s + c.costInr, 0)
      + (mAds?.rows ?? []).reduce((s, r) => s + Number(r.spend ?? 0), 0);
    const revenue = sum(cur, 2);
    out.kpis = [
      { key: "visitors", label: "Total visitors", value: sum(cur, 0), changePct: pct(sum(cur, 0), sum(prev, 0)), series: cur.map((r) => r[0]) },
      { key: "conversions", label: "Conversions", value: sum(cur, 1), changePct: pct(sum(cur, 1), sum(prev, 1)), series: cur.map((r) => r[1]) },
      { key: "revenue", label: "Revenue", value: revenue, changePct: pct(revenue, sum(prev, 2)), series: cur.map((r) => r[2]) },
      { key: "roi", label: "ROI", value: spend > 0 ? +(((revenue - spend) / spend) * 100).toFixed(0) : null, changePct: null, series: [] }
    ];
  } else {
    out.kpis = base.kpis.map((k) => ({ ...k, value: null, changePct: null, series: [] }));
    out.trend = { labels: base.trend.labels, visitors: base.trend.labels.map(() => 0), revenue: base.trend.labels.map(() => 0) };
  }

  if (connected.ga4 && audience?.rows?.length) {
    const total = audience.rows.reduce((s, r) => s + r.values[0], 0) || 1;
    out.audience = audience.rows
      .filter((r) => r.dims[0] === "new" || r.dims[0] === "returning")
      .map((r) => ({
        label: r.dims[0] === "new" ? "New users" : "Returning users",
        value: Math.round((r.values[0] / total) * 100),
        color: r.dims[0] === "new" ? COLORS.new : COLORS.returning
      }));
  } else if (!connected.ga4) {
    out.audience = [];
  }

  const rows: CampaignRow[] = [
    ...(gAds?.campaigns ?? []).map((c) => ({
      platform: "google_ads" as const, name: c.name, status: (c.status === "ENABLED" ? "active" : "paused") as "active" | "paused",
      amountInr: c.costInr, changePct: null, share: 0
    })),
    ...(mAds?.rows ?? []).map((r) => ({
      platform: "meta_ads" as const, name: r.campaign_name ?? "Meta campaign", status: "active" as const,
      amountInr: Number(r.spend ?? 0), changePct: null, share: 0
    }))
  ].sort((a, b) => b.amountInr - a.amountInr).slice(0, 4);
  const top = rows[0]?.amountInr || 1;
  out.campaigns = rows.map((r) => ({ ...r, share: r.amountInr / top }));
  return out;
}

export async function getDashboard(orgId: string, userId: string, plan: Plan): Promise<DashboardData> {
  const ctx: ToolContext = { orgId, userId, runId: "dashboard", plan, requestId: "dashboard" };
  try {
    const { value } = await cached(cacheKey("dashboard", "v1", orgId, new Date().toISOString().slice(0, 13)), 15 * 60, async () => {
      return (await liveDashboard(ctx)) ?? sampleDashboard();
    });
    return value;
  } catch (e) {
    log.warn("dashboard_live_failed", { orgId, err: String(e) });
    return sampleDashboard();
  }
}

export async function dashboardExtras(orgId: string) {
  const db = adminClient();
  const [{ count: pendingApprovals }, { data: brand }, { data: recentRuns }] = await Promise.all([
    db.from("approvals").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "pending"),
    db.from("brand_profiles").select("brand_name").eq("org_id", orgId).maybeSingle(),
    db.from("agent_runs").select("id, agent_id, status, created_at").eq("org_id", orgId).order("created_at", { ascending: false }).limit(5)
  ]);
  return { pendingApprovals: pendingApprovals ?? 0, hasBrand: !!brand?.brand_name, recentRuns: recentRuns ?? [], geo: await geoSummary(orgId) };
}

/** Latest AI-visibility score vs the previous check, from geo_checks (GEO agent runs). */
async function geoSummary(orgId: string) {
  const { data } = await adminClient()
    .from("geo_checks")
    .select("run_id, brand_mentioned, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(400);
  if (!data?.length) return null;
  const runs: { runId: string; at: string; total: number; hits: number }[] = [];
  for (const r of data) {
    let g = runs.find((x) => x.runId === r.run_id);
    if (!g) {
      if (runs.length === 2) break;
      g = { runId: r.run_id, at: r.created_at, total: 0, hits: 0 };
      runs.push(g);
    }
    g.total++;
    if (r.brand_mentioned) g.hits++;
  }
  const score = (g: { total: number; hits: number }) => Math.round((g.hits / Math.max(1, g.total)) * 100);
  return {
    visibilityPct: score(runs[0]),
    previousPct: runs[1] ? score(runs[1]) : null,
    answers: runs[0].total,
    checkedAt: runs[0].at,
    runId: runs[0].runId
  };
}
