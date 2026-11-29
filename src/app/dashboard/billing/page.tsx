"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { agentCard } from "@/agents/catalog";
import { PLANS, type Plan } from "@/lib/plans";
import { ErrorNote, PageHeader, inr } from "@/components/ui";

interface Usage {
  plan: Plan; role: string;
  today: { used: number; limit: number };
  last30Days: Record<string, { tokens: number; costInr: number; calls: number }>;
}

export default function BillingPage() {
  const [u, setU] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api<Usage>("/api/usage").then(setU).catch((e) => setError(e.message)); }, []);

  async function upgrade(plan: "pro" | "agency") {
    try {
      const r = await api<{ checkoutUrl: string }>("/api/billing/checkout", { method: "POST", body: JSON.stringify({ plan }) });
      window.location.href = r.checkoutUrl;
    } catch (e) { setError((e as Error).message); }
  }

  const rows = Object.entries(u?.last30Days ?? ({} as Usage["last30Days"])).sort((a, b) => b[1].costInr - a[1].costInr);

  return (
    <>
      <PageHeader title="Plan & usage" subtitle="See where your AI allowance goes, by agent." />
      <ErrorNote message={error} />
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(PLANS) as Plan[]).map((k) => (
          <div key={k} className={`card p-5 ${u?.plan === k ? "ring-2 ring-brand-500" : ""}`}>
            <p className="font-semibold">{PLANS[k].label}</p>
            <p className="mt-1 text-2xl font-bold">{inr(PLANS[k].priceInr)}<span className="text-sm font-normal text-slate-500">/mo</span></p>
            <p className="mt-2 text-sm text-slate-600">{(PLANS[k].dailyTokens / 1000).toLocaleString("en-IN")}k tokens/day · {PLANS[k].requestsPerMinute} runs/min</p>
            {u?.plan === k ? <p className="mt-4 text-sm font-medium text-brand-700">Current plan</p>
              : k !== "free" && u?.role === "owner" ? <button className="btn-primary mt-4 w-full" onClick={() => upgrade(k as "pro" | "agency")}>Upgrade</button> : null}
          </div>
        ))}
      </div>

      <div className="card mt-6 p-5">
        <h2 className="font-semibold">Today</h2>
        <p className="mt-1 text-sm text-slate-600">{u ? `${u.today.used.toLocaleString("en-IN")} of ${u.today.limit.toLocaleString("en-IN")} tokens used` : "…"}</p>
      </div>

      <div className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="p-3">Agent (last 30 days)</th><th className="p-3">Calls</th><th className="p-3">Tokens</th><th className="p-3">Cost</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={4}>No usage yet.</td></tr>}
            {rows.map(([agent, v]) => (
              <tr key={agent}>
                <td className="p-3">{agentCard(agent)?.name ?? agent}</td>
                <td className="p-3">{v.calls}</td>
                <td className="p-3">{v.tokens.toLocaleString("en-IN")}</td>
                <td className="p-3">{inr(v.costInr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
