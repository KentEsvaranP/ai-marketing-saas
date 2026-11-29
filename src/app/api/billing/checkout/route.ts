import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { ApiError, parseJson, route } from "@/lib/http";
import { env } from "@/lib/env";
import { adminClient } from "@/lib/supabase/admin";

const Body = z.object({ plan: z.enum(["pro", "agency"]) });

/** Creates a Razorpay subscription and returns its hosted checkout link. Owner only. */
export const POST = route(async (req) => {
  const ctx = await requireContext(req, { roles: ["owner"] });
  const { plan } = await parseJson(req, Body);
  const planId = plan === "pro" ? env.razorpayPlanPro() : env.razorpayPlanAgency();
  if (!planId || !env.razorpayKeyId()) throw new ApiError(503, "Billing is not configured yet");

  const auth = Buffer.from(`${env.razorpayKeyId()}:${env.razorpayKeySecret()}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      plan_id: planId,
      total_count: 120,          // monthly, up to 10 years; customer can cancel any time
      customer_notify: 1,
      notes: { org_id: ctx.orgId, plan } // echoed back in webhooks
    })
  });
  if (!res.ok) throw new ApiError(502, "Payment provider unavailable, please try again");
  const sub = (await res.json()) as { id: string; short_url: string };
  await adminClient().from("organizations").update({ razorpay_subscription_id: sub.id }).eq("id", ctx.orgId);
  return Response.json({ checkoutUrl: sub.short_url });
});
