import { requireContext } from "@/lib/auth";
import { route } from "@/lib/http";
import { env } from "@/lib/env";
import { signHmacSha256 } from "@/lib/crypto";

/**
 * Starts Google OAuth for Search Console, GA4 and Google Ads.
 * Least privilege (Layer 4): read-only scopes for GSC and GA4. Google Ads has a single
 * scope; budget changes still require human approval inside the app.
 */
const SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/adwords"
];

export const GET = route(async (req) => {
  const ctx = await requireContext(req, { roles: ["owner", "admin"] });
  const payload = Buffer.from(JSON.stringify({ o: ctx.orgId, u: ctx.userId, t: Date.now() })).toString("base64url");
  const state = `${payload}.${signHmacSha256(payload, env.encryptionKey())}`;
  const params = new URLSearchParams({
    client_id: env.googleClientId(),
    redirect_uri: `${env.appUrl()}/api/integrations/google/callback`,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    scope: SCOPES.join(" "),
    state
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, 302);
});
