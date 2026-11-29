import { env } from "@/lib/env";
import { verifyHmacSha256 } from "@/lib/crypto";
import { adminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";

export const runtime = "nodejs";

/**
 * Razorpay subscription webhooks (Layer 2 scenario: fake POSTs must not upgrade anyone).
 * Check 1: HMAC signature of the RAW body with the webhook secret.
 * Check 2: idempotency by event id (replays are ignored).
 * Check 3: the subscription id must match the one we created for that org, and the
 *          plan is derived from Razorpay's plan_id, never from client-provided notes.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyHmacSha256(raw, req.headers.get("x-razorpay-signature"), env.razorpayWebhookSecret())) {
    log.warn("razorpay_bad_signature", {});
    return new Response("Invalid signature", { status: 401 });
  }

  const eventId = req.headers.get("x-razorpay-event-id");
  const db = adminClient();
  if (eventId) {
    const { error } = await db.from("webhook_events").insert({ id: `razorpay:${eventId}`, provider: "razorpay" });
    if (error?.code === "23505") return Response.json({ ok: true, duplicate: true });
  }

  const evt = JSON.parse(raw) as {
    event: string;
    payload: { subscription?: { entity: { id: string; plan_id: string; current_end?: number; notes?: { org_id?: string } } } };
  };
  const sub = evt.payload.subscription?.entity;
  if (!sub?.notes?.org_id) return Response.json({ ok: true, ignored: true });

  const { data: org } = await db.from("organizations").select("id, razorpay_subscription_id").eq("id", sub.notes.org_id).maybeSingle();
  if (!org || org.razorpay_subscription_id !== sub.id) {
    log.warn("razorpay_subscription_mismatch", { orgId: sub.notes.org_id, subId: sub.id });
    return Response.json({ ok: true, ignored: true });
  }

  const planFromId = sub.plan_id === env.razorpayPlanPro() ? "pro" : sub.plan_id === env.razorpayPlanAgency() ? "agency" : null;
  let update: Record<string, unknown> | null = null;
  switch (evt.event) {
    case "subscription.activated":
    case "subscription.charged":
    case "subscription.resumed":
      if (planFromId) update = { plan: planFromId, plan_renews_at: sub.current_end ? new Date(sub.current_end * 1000).toISOString() : null };
      break;
    case "subscription.cancelled":
    case "subscription.halted":
    case "subscription.completed":
    case "subscription.paused":
      update = { plan: "free", plan_renews_at: null };
      break;
  }
  if (update) {
    await db.from("organizations").update(update).eq("id", org.id);
    log.info("plan_changed", { orgId: org.id, event: evt.event, ...update });
  }
  return Response.json({ ok: true });
}
