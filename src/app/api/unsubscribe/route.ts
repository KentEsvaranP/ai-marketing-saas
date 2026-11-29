import { z } from "zod";
import { clientIp, parseJson, route } from "@/lib/http";
import { enforceIpLimit } from "@/lib/ratelimit";
import { adminClient } from "@/lib/supabase/admin";

const Body = z.object({ org: z.string().uuid(), email: z.string().trim().toLowerCase().email().max(254) });

/** Public unsubscribe endpoint, IP rate-limited (Layer 9). Always answers the same way. */
export const POST = route(async (req) => {
  await enforceIpLimit(clientIp(req), 10);
  const { org, email } = await parseJson(req, Body);
  await adminClient().from("email_suppressions").upsert({ org_id: org, email }, { onConflict: "org_id,email", ignoreDuplicates: true });
  return Response.json({ ok: true });
});
