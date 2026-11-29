import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { complete, extractJson, modelFor } from "@/lib/llm";
import { PLANS, planAllowsAgent, type Plan } from "@/lib/plans";
import { enqueueRun } from "@/lib/queue";
import { ApiError } from "@/lib/http";
import { AGENT_CATALOG } from "./catalog";
import type { AgentId } from "./types";

/**
 * Campaign Orchestrator: turns one business goal into an ordered plan of agent steps,
 * then runs them ONE AT A TIME through the queue (each step is its own short job, so
 * serverless time limits never apply to the whole campaign: Layer 6).
 * Each step sees the earlier steps' outputs (runner.campaignContext).
 */
interface PlanStep { agent: AgentId; instruction: string }
interface CampaignPlan { name: string; steps: PlanStep[] }

const MAX_STEPS = 7;

export async function planAndStartCampaign(opts: { orgId: string; userId: string; plan: Plan; goal: string; requestId: string }) {
  const db = adminClient();

  // Layer 9: campaigns are expensive, so they get their own daily cap per plan.
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await db.from("campaigns").select("id", { count: "exact", head: true })
    .eq("org_id", opts.orgId).gte("created_at", since);
  if ((count ?? 0) >= PLANS[opts.plan].campaignsPerDay) {
    throw new ApiError(429, "You have reached today's campaign limit for your plan.");
  }

  const allowed = AGENT_CATALOG.filter((a) => planAllowsAgent(opts.plan, a.id));
  const menu = allowed.map((a) => `- ${a.id}: ${a.name}. ${a.responsibilities.join(", ")}`).join("\n");

  const raw = await complete({
    model: modelFor(PLANS[opts.plan].modelTier),
    maxTokens: 1200,
    temperature: 0.2,
    system: `You are the campaign orchestrator of a multi-agent marketing platform. Break the user's goal into 2-${MAX_STEPS} ordered steps, each assigned to exactly one agent from this list:
${menu}
Typical order: research/competitor → strategy → seo → content/social/email/ads → automation. Only include agents the goal needs. Content agents get automatic compliance review, so add "compliance" only for an extra audit.
Each instruction must be a self-contained brief for that agent (1-4 sentences) that builds on earlier steps.
Reply with ONLY JSON: {"name":"short campaign name","steps":[{"agent":"id","instruction":"..."}]}`,
    messages: [{ role: "user", content: `<goal>\n${opts.goal}\n</goal>` }]
  }, { orgId: opts.orgId, userId: opts.userId, agentId: "orchestrator", requestId: opts.requestId });

  let plan: CampaignPlan;
  try {
    plan = extractJson<CampaignPlan>(raw);
  } catch {
    throw new ApiError(502, "Could not plan this campaign. Please rephrase the goal and try again.");
  }
  const allowedIds = new Set(allowed.map((a) => a.id));
  const steps = (plan.steps ?? []).filter((s) => allowedIds.has(s.agent) && s.instruction?.trim()).slice(0, MAX_STEPS);
  if (!steps.length) throw new ApiError(422, "No suitable agents for this goal on your plan.");

  const { data: campaign, error } = await db.from("campaigns").insert({
    org_id: opts.orgId, created_by: opts.userId, name: String(plan.name ?? "Campaign").slice(0, 120),
    goal: opts.goal, status: "running", plan: { steps }
  }).select("id").single();
  if (error) throw error;

  // Create every step as a queued run (status "queued" = waiting its turn); start step 1.
  for (const [i, s] of steps.entries()) {
    const { error: e } = await db.from("agent_runs").insert({
      org_id: opts.orgId, user_id: opts.userId, campaign_id: campaign.id, agent_id: s.agent,
      input: { brief: s.instruction.slice(0, 4000), step: String(i + 1) }, request_id: opts.requestId,
      // Stagger timestamps so ordering by created_at is the plan order
      created_at: new Date(Date.now() + i).toISOString()
    });
    if (e) throw e;
  }
  await advanceCampaign(campaign.id);
  return { campaignId: campaign.id, name: plan.name, steps };
}

/** Called after each step finishes: enqueue the next waiting step, or close the campaign. */
export async function advanceCampaign(campaignId: string) {
  const db = adminClient();
  const { data: runs } = await db.from("agent_runs").select("id, status")
    .eq("campaign_id", campaignId).order("created_at", { ascending: true });
  if (!runs?.length) return;

  if (runs.some((r) => r.status === "running")) return;
  if (runs.some((r) => r.status === "failed")) {
    await db.from("campaigns").update({ status: "failed" }).eq("id", campaignId);
    return;
  }

  const { data: lock } = await db.from("campaigns").select("plan").eq("id", campaignId).single();
  const enqueued = new Set<string>(((lock?.plan as { enqueued?: string[] })?.enqueued) ?? []);
  const next = runs.find((r) => r.status === "queued" && !enqueued.has(r.id));
  const waiting = runs.find((r) => r.status === "queued");

  if (next) {
    enqueued.add(next.id);
    await db.from("campaigns").update({ plan: { ...(lock?.plan as object), enqueued: [...enqueued] } }).eq("id", campaignId);
    await enqueueRun(next.id);
    return;
  }
  if (!waiting) {
    const status = runs.some((r) => r.status === "awaiting_approval") ? "awaiting_approval" : "completed";
    await db.from("campaigns").update({ status }).eq("id", campaignId);
  }
}
