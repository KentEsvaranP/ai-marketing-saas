import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let admin: SupabaseClient | null = null;

/**
 * Service-role client. BYPASSES RLS. Server code only (Layer 8).
 * Every query made with it MUST filter by an org_id that the caller has already
 * been verified to belong to (see lib/auth.ts).
 */
export function adminClient(): SupabaseClient {
  if (!admin) {
    admin = createClient(env.supabaseUrl(), env.supabaseServiceKey(), {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return admin;
}
