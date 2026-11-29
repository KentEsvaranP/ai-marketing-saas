"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function Form() {
  const org = useSearchParams().get("o") ?? "";
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ org, email }) });
    if (res.ok) setDone(true); else setError(true);
  }

  if (done) return <p className="text-sm text-slate-700">You have been unsubscribed. You will not receive further marketing emails from this sender.</p>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="label" htmlFor="email">Your email address</label>
      <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn-primary w-full" disabled={!org}>Unsubscribe</button>
      {error && <p className="text-sm text-red-600">Could not process the request. Please try again.</p>}
    </form>
  );
}

export default function UnsubscribePage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="mb-4 text-lg font-semibold">Unsubscribe</h1>
        <Suspense><Form /></Suspense>
      </div>
    </main>
  );
}
