import { requireContext } from "@/lib/auth";
import { route, forbidden, badRequest } from "@/lib/http";
import { env } from "@/lib/env";
import { verifyHmacSha256 } from "@/lib/crypto";
import { getIntegration, saveIntegration } from "@/lib/integrations";
import { invalidatePrefix } from "@/lib/cache";

export const GET = route(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (!code) throw badRequest("Missing code");

  const [payload, sig] = state.split(".");
  if (!payload || !verifyHmacSha256(payload, sig ?? null, env.encryptionKey())) throw forbidden("Invalid OAuth state");
  const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as { o: string; u: string; t: number };
  if (Date.now() - s.t > 10 * 60_000) throw forbidden("OAuth state expired, please try again");

  // The browser session must be the same user who started the flow, in the same org.
  const ctx = await requireContext(new Request(req.url, { headers: { ...Object.fromEntries(req.headers), "x-org-id": s.o } }), { roles: ["owner", "admin"] });
  if (ctx.userId !== s.u) throw forbidden("Signed-in user changed during OAuth");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId(),
      client_secret: env.googleClientSecret(),
      redirect_uri: `${env.appUrl()}/api/integrations/google/callback`,
      grant_type: "authorization_code"
    })
  });
  if (!res.ok) throw badRequest("Google did not accept the authorization. Please try again.");
  const tokens = (await res.json()) as { refresh_token?: string };
  if (!tokens.refresh_token) throw badRequest("Google did not return offline access. Remove the app from your Google account permissions and reconnect.");

  const existing = await getIntegration(ctx.orgId, "google");
  await saveIntegration(ctx.orgId, ctx.userId, "google", existing?.config ?? {}, { refreshToken: tokens.refresh_token });
  await invalidatePrefix(`c:gtoken:${ctx.orgId}`);
  return Response.redirect(`${env.appUrl()}/dashboard/settings?connected=google`, 302);
});
