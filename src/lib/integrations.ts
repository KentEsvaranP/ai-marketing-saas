import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { env } from "@/lib/env";
import { cached } from "@/lib/cache";

export type Provider =
  | "google" | "google_ads" | "meta_ads" | "hubspot" | "resend"
  | "wordpress" | "n8n" | "tavily" | "apollo" | "voyage";

export interface Integration<S = Record<string, string>> {
  config: Record<string, string>;
  secret: S | null;
}

/** Load an org's integration with its decrypted secret. Server only. */
export async function getIntegration<S = Record<string, string>>(orgId: string, provider: Provider): Promise<Integration<S> | null> {
  const { data } = await adminClient()
    .from("integrations")
    .select("config, secret_ciphertext")
    .eq("org_id", orgId)
    .eq("provider", provider)
    .maybeSingle();
  if (!data) return null;
  return {
    config: (data.config ?? {}) as Record<string, string>,
    secret: data.secret_ciphertext ? decryptJson<S>(data.secret_ciphertext, env.encryptionKey()) : null
  };
}

export async function saveIntegration(orgId: string, userId: string, provider: Provider, config: Record<string, string>, secret?: unknown) {
  const row: Record<string, unknown> = {
    org_id: orgId,
    provider,
    config,
    connected_by: userId,
    updated_at: new Date().toISOString()
  };
  if (secret !== undefined) row.secret_ciphertext = encryptJson(secret, env.encryptionKey());
  const { error } = await adminClient().from("integrations").upsert(row, { onConflict: "org_id,provider" });
  if (error) throw error;
}

/** Org's own key first (BYO), then the platform key, else null => tool reports "not connected". */
export async function apiKeyFor(orgId: string, provider: "tavily" | "resend" | "apollo" | "voyage" | "hubspot"): Promise<string | null> {
  const own = await getIntegration<{ apiKey: string }>(orgId, provider);
  if (own?.secret?.apiKey) return own.secret.apiKey;
  const platform: Record<string, () => string> = {
    tavily: env.tavilyKey, resend: env.resendKey, voyage: env.voyageKey
  };
  return platform[provider]?.() || null;
}

/** Google OAuth access token from the stored refresh token, cached ~50 min (Layer 10). */
export async function googleAccessToken(orgId: string): Promise<string | null> {
  const integ = await getIntegration<{ refreshToken: string }>(orgId, "google");
  if (!integ?.secret?.refreshToken) return null;
  const refreshToken = integ.secret.refreshToken;
  const { value } = await cached(`c:gtoken:${orgId}`, 50 * 60, async () => {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.googleClientId(),
        client_secret: env.googleClientSecret(),
        refresh_token: refreshToken,
        grant_type: "refresh_token"
      })
    });
    if (!res.ok) throw new Error(`Google token refresh failed: ${res.status}`);
    const j = (await res.json()) as { access_token: string };
    return j.access_token;
  });
  return value;
}
