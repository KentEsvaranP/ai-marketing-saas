import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { clientIp, parseJson, route } from "@/lib/http";
import { enforceRateLimits } from "@/lib/ratelimit";
import { decideApproval } from "@/agents/approvals";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ decision: z.enum(["approve", "reject"]) });

/** POST /api/approvals/:id – only owners/admins may release real-world actions (Layer 4). */
export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params;
  const ctx = await requireContext(req, { roles: ["owner", "admin"] });
  await enforceRateLimits({ userId: ctx.userId, ip: clientIp(req), plan: ctx.plan });
  const { decision } = await parseJson(req, Body);
  const result = await decideApproval({ approvalId: id, orgId: ctx.orgId, userId: ctx.userId, plan: ctx.plan, requestId: ctx.requestId, decision });
  return Response.json(result);
});
