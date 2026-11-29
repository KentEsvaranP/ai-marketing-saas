import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/http";
import { log } from "@/lib/logger";
import { TOOLS } from "./tools";
import type { Plan } from "@/lib/plans";

/**
 * Human decision on an external action (send email, publish, change budget, trigger workflow).
 * The claim is atomic (pending -> approved) so a double-click cannot run it twice.
 * Every decision and result is stored on the approval row (audit trail, Layer 12).
 */
export async function decideApproval(opts: {
  approvalId: string; orgId: string; userId: string; plan: Plan; requestId: string; decision: "approve" | "reject";
}) {
  const db = adminClient();
  const newStatus = opts.decision === "approve" ? "approved" : "rejected";
  const { data: approval } = await db.from("approvals")
    .update({ status: newStatus, decided_by: opts.userId, decided_at: new Date().toISOString() })
    .eq("id", opts.approvalId).eq("org_id", opts.orgId).eq("status", "pending")
    .select("id, run_id, tool, args").maybeSingle();
  if (!approval) throw new ApiError(409, "This approval was already decided or does not exist.");

  if (opts.decision === "reject") {
    await finishRunIfNoPending(approval.run_id);
    return { status: "rejected" as const };
  }

  const tool = TOOLS[approval.tool];
  if (!tool || tool.risk !== "external_action") throw new ApiError(400, "Unknown action");

  try {
    const result = await tool.run(approval.args as never, {
      orgId: opts.orgId, userId: opts.userId, runId: approval.run_id, plan: opts.plan, requestId: opts.requestId
    });
    await db.from("approvals").update({ status: "executed", result: result as object }).eq("id", approval.id);
    log.info("approval_executed", { approvalId: approval.id, tool: approval.tool, by: opts.userId });
    await finishRunIfNoPending(approval.run_id);
    return { status: "executed" as const, result };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Action failed";
    await db.from("approvals").update({ status: "failed", result: { error: message } }).eq("id", approval.id);
    log.warn("approval_failed", { approvalId: approval.id, tool: approval.tool, err: message });
    await finishRunIfNoPending(approval.run_id);
    return { status: "failed" as const, error: message };
  }
}

async function finishRunIfNoPending(runId: string) {
  const db = adminClient();
  const { count } = await db.from("approvals").select("id", { count: "exact", head: true })
    .eq("run_id", runId).eq("status", "pending");
  if ((count ?? 0) === 0) {
    await db.from("agent_runs").update({ status: "completed" }).eq("id", runId).eq("status", "awaiting_approval");
  }
}
