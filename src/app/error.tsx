"use client";
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

// Layer 13: graceful degradation, never a blank screen or a stack trace.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="card max-w-md p-6 text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate-600">We have been notified. Your work is saved; please try again.</p>
        {error.digest && <p className="mt-2 text-xs text-slate-400">Reference: {error.digest}</p>}
        <button className="btn-primary mt-4" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
