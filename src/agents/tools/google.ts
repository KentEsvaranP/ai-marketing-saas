import "server-only";
import type { ToolDef } from "@/agents/types";
import { getIntegration, googleAccessToken } from "@/lib/integrations";
import { clampDays, dateRange, fetchJson, notConnected } from "./util";

/** SEO Agent: Google Search Console Search Analytics (read-only scope). */
export const gscSearchAnalytics: ToolDef<{ days?: number; dimensions?: string[]; row_limit?: number }> = {
  name: "gsc_search_analytics",
  description: "Get Google Search Console clicks, impressions, CTR and average position for the connected site. Dimensions: query, page, country, device.",
  input_schema: {
    type: "object",
    properties: {
      days: { type: "integer", description: "Look-back window in days (default 28)" },
      dimensions: { type: "array", items: { type: "string", enum: ["query", "page", "country", "device", "date"] } },
      row_limit: { type: "integer", maximum: 250 }
    }
  },
  risk: "read",
  async run(args, ctx) {
    const token = await googleAccessToken(ctx.orgId);
    const integ = await getIntegration(ctx.orgId, "google");
    const site = integ?.config.gscSiteUrl;
    if (!token || !site) return notConnected("Google Search Console");
    const { start, end } = dateRange(clampDays(args.days));
    const j = await fetchJson<{ rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] }>(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: start,
          endDate: end,
          dimensions: args.dimensions?.length ? args.dimensions.slice(0, 3) : ["query"],
          rowLimit: Math.min(250, Number(args.row_limit) || 100)
        })
      }
    );
    return {
      ok: true, site, start, end,
      rows: (j.rows ?? []).map((r) => ({ keys: r.keys, clicks: r.clicks, impressions: r.impressions, ctr: +(r.ctr * 100).toFixed(2), position: +r.position.toFixed(1) }))
    };
  }
};

/** Analytics & Strategy Agents: GA4 Data API runReport. */
export const ga4RunReport: ToolDef<{ days?: number; metrics?: string[]; dimensions?: string[]; limit?: number }> = {
  name: "ga4_run_report",
  description: "Run a Google Analytics 4 report. Common metrics: sessions, totalUsers, conversions, engagementRate, purchaseRevenue. Common dimensions: sessionDefaultChannelGroup, sessionSourceMedium, landingPage, date, country, deviceCategory.",
  input_schema: {
    type: "object",
    properties: {
      days: { type: "integer" },
      metrics: { type: "array", items: { type: "string" }, maxItems: 8 },
      dimensions: { type: "array", items: { type: "string" }, maxItems: 4 },
      limit: { type: "integer", maximum: 500 }
    }
  },
  risk: "read",
  async run(args, ctx) {
    const token = await googleAccessToken(ctx.orgId);
    const integ = await getIntegration(ctx.orgId, "google");
    const property = integ?.config.ga4PropertyId;
    if (!token || !property) return notConnected("Google Analytics 4");
    const { start, end } = dateRange(clampDays(args.days));
    const metrics = (args.metrics?.length ? args.metrics : ["sessions", "totalUsers", "conversions"]).slice(0, 8);
    const dimensions = (args.dimensions?.length ? args.dimensions : ["sessionDefaultChannelGroup"]).slice(0, 4);
    const j = await fetchJson<{
      rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[];
    }>(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(property)}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        dateRanges: [{ startDate: start, endDate: end }],
        metrics: metrics.map((name) => ({ name })),
        dimensions: dimensions.map((name) => ({ name })),
        limit: Math.min(500, Number(args.limit) || 50)
      })
    });
    return {
      ok: true, start, end, dimensions, metrics,
      rows: (j.rows ?? []).map((r) => ({
        dims: r.dimensionValues.map((d) => d.value),
        values: r.metricValues.map((m) => Number(m.value))
      }))
    };
  }
};
