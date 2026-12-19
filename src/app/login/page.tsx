"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Zap } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/browser";

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const next = params.get("next") ?? "/dashboard";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(params.get("error") ? "error" : "idle");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const supabase = createBrowserSupabase();

  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

async function magicLink(e: React.FormEvent) {
  e.preventDefault();
  setState("sending");
  setErrorMsg(null);
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo() }
  });
  if (error) {
    console.error("Magic link failed:", error.status, error.message);
    setErrorMsg(error.message);
    setState("error");
    return;
  }
  setState("sent");
}

  async function googleSignIn() {
    setState("idle");
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) {
      console.error("Google sign-in failed:", error.message);
      setState("error");
    }
  }

  async function guestSignIn() {
    setBusy(true);
    const { error } = await supabase.auth.signInAnonymously();
    if (error) {
      console.error("Guest sign-in failed:", error.message);
      setState("error");
      setBusy(false);
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="card w-full max-w-sm p-6 sm:p-8">
      <Link href="/" className="mb-6 flex items-center gap-2 font-semibold">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Zap size={18} /></span>
        MarketPilot AI
      </Link>
      <h1 className="text-xl font-semibold">Sign in or create an account</h1>
      <p className="mt-1 text-sm text-slate-600">We will email you a secure sign-in link.</p>

      <button type="button" className="btn-ghost mt-6 w-full" onClick={googleSignIn}>
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
      </div>

      {state === "sent" ? (
        <p className="rounded-xl bg-green-50 p-4 text-sm text-green-800">Check your inbox for a sign-in link to {email}.</p>
      ) : (
        <form onSubmit={magicLink} className="space-y-3">
          <label className="label" htmlFor="email">Work email</label>
          <input id="email" className="input" type="email" required autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.in" />
          <button className="btn-primary w-full" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : "Email me a link"}
          </button>
        </form>
      )}

      {/* Always visible: outside the form/sent switch above */}
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />or just for preview<span className="h-px flex-1 bg-slate-200" />
      </div>
      <button type="button" className="btn-ghost mt-3 w-full" onClick={guestSignIn} disabled={busy}>
        {busy ? "Opening preview…" : "Take a look as a guest"}
      </button>

      {state === "error" && <p className="mt-3 text-sm text-red-600">{errorMsg ?? "Sign-in failed. Please try again."}</p>}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}