import { requireContext } from "@/lib/auth";
import { route } from "@/lib/http";
import { PLANS } from "@/lib/plans";
import { tokensUsedToday } from "@/lib/quota";
import { dashboardExtras, getDashboard } from "@/lib/dashboard";

export const runtime = "nodejs";

/** GET /api/dashboard – everything the Overview page needs in one call (cached 15 min). */
export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const [data, extras, used] = await Promise.all([
    getDashboard(ctx.orgId, ctx.userId, ctx.plan),
    dashboardExtras(ctx.orgId),
    tokensUsedToday(ctx.orgId)
  ]);
  return Response.json({
    ...data,
    ...extras,
    plan: ctx.plan,
    usage: { used, limit: PLANS[ctx.plan].dailyTokens }
  });
});
