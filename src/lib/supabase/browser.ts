"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser client: anon key only. Safe because every table has RLS (Layer 8). */
export function createBrowserSupabase() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
