"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { ErrorNote, Spinner } from "./ui";

export function CampaignLauncher() {
  const router = useRouter();
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/campaigns", { method: "POST", body: JSON.stringify({ goal }) });
      router.push("/dashboard/campaigns");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={start} className="space-y-3">
      <label htmlFor="goal" className="sr-only">Campaign goal</label>
      <textarea
        id="goal" className="input min-h-28" maxLength={3000} required value={goal} onChange={(e) => setGoal(e.target.value)}
        placeholder="e.g. Get 200 demo sign-ups in January for our clinic-management app from dentists in Chennai and Coimbatore, budget ₹1.5 lakh"
      />
      <ErrorNote message={error} />
      <button className="btn-primary w-full sm:w-auto" disabled={busy || goal.trim().length < 10}>
        {busy ? <><Spinner /> Planning…</> : "Plan & start campaign"}
      </button>
    </form>
  );
}
