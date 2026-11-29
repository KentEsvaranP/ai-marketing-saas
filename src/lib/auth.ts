import "server-only";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { forbidden, unauthorized, ApiError } from "@/lib/http";
import { isPlan, type Plan } from "@/lib/plans";
import { log } from "@/lib/logger";

export type Role = "owner" | "admin" | "member";

export interface RequestContext {
  userId: string;
  email: string | undefined;
  orgId: string;
  role: Role;
  plan: Plan;
  requestId: string;
}

/**
 * Layer 4: authenticate + authorize on the server for EVERY request.
 * - user id comes from the verified session token, never the body
 * - org membership and plan are loaded from the database
 */
export async function requireContext(req: Request, opts: { roles?: Role[] } = {}): Promise<RequestContext> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser(); // verifies JWT with Supabase Auth
  if (!user) throw unauthorized();

  const requestedOrg = req.headers.get("x-org-id") ?? new URL(req.url).searchParams.get("org");
  const admin = adminClient();

  let query = admin.from("org_members").select("org_id, role, organizations(plan)").eq("user_id", user.id);
  if (requestedOrg) query = query.eq("org_id", requestedOrg);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(1).maybeSingle();

// Guests (anonymous sign-in) can view everything but change nothing and spend no AI credits.
if (user.is_anonymous && req.method !== "GET") {
  throw forbidden("You're in guest preview mode. Create a free account to run agents and save changes.");
}

if (error) {
  log.error("membership_lookup_failed", { userId: user.id, requestedOrg, code: error.code, message: error.message });
  throw new ApiError(500, "Could not load your workspace. Please try again.");
}
if (!data) {
  log.warn("not_a_member", { userId: user.id, requestedOrg });
  throw forbidden("You are not a member of this workspace");
}

  const orgPlan = (data.organizations as unknown as { plan: string } | null)?.plan;
  const role = data.role as Role;
  if (opts.roles && !opts.roles.includes(role)) throw forbidden("Your role cannot perform this action");

  return {
    userId: user.id,
    email: user.email,
    orgId: data.org_id as string,
    role,
    plan: isPlan(orgPlan) ? orgPlan : "free",
    requestId: req.headers.get("x-request-id") ?? crypto.randomUUID()
  };
}
