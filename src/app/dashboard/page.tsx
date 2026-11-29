"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { AGENT_CATALOG } from "@/agents/catalog";
import { AgentIcon } from "@/components/Icon";
import { PageHeader, StatusBadge, when } from "@/components/ui";
import { CampaignLauncher } from "@/components/CampaignLauncher";

interface Usage { plan: string; today: { used: number; limit: number } }
interface Run { id: string; agent_id: string; status: string; created_at: string }

export default function Overview() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    api<Usage>("/api/usage").then(setUsage).catch(() => {});
    api<{ runs: Run[] }>("/api/runs?limit=6").then((r) => setRuns(r.runs)).catch(() => {});
    api<{ approvals: unknown[] }>("/api/approvals").then((r) => setPending(r.approvals.length)).catch(() => {});
  }, []);

  const pct = usage ? Math.min(100, Math.round((usage.today.used / usage.today.limit) * 100)) : 0;

  return (
    <>
      <PageHeader title="Overview" subtitle="Give the team a goal, or work with one agent directly." />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5 md:col-span-2">
          <h2 className="font-semibold">Launch a multi-agent campaign</h2>
          <p className="mt-1 text-sm text-slate-600">The orchestrator plans the steps and hands work from one agent to the next.</p>
          <div className="mt-4"><CampaignLauncher /></div>
        </div>
        <div className="grid gap-4">
          <div className="card p-5">
            <p className="text-sm text-slate-600">AI allowance today</p>
            <p className="mt-1 text-2xl font-semibold">{pct}%</p>
            <div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>
            <p className="mt-2 text-xs capitalize text-slate-500">{usage?.plan ?? "…"} plan · resets at midnight IST</p>
          </div>
          <Link href="/dashboard/approvals" className="card block p-5 hover:border-brand-500">
            <p className="text-sm text-slate-600">Waiting for your approval</p>
            <p className="mt-1 text-2xl font-semibold">{pending}</p>
          </Link>
        </div>
      </div>

      <h2 className="mb-3 mt-8 font-semibold">Agents</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {AGENT_CATALOG.map((a) => (
          <Link key={a.id} href={`/dashboard/agents/${a.id}`} className="card flex items-center gap-3 p-4 hover:border-brand-500">
            <AgentIcon name={a.icon} size={20} className="shrink-0 text-brand-600" />
            <span className="text-sm font-medium leading-tight">{a.name.replace(" Agent", "")}</span>
          </Link>
        ))}
      </div>

      <h2 className="mb-3 mt-8 font-semibold">Recent runs</h2>
      <div className="card divide-y divide-slate-100">
        {runs.length === 0 && <p className="p-5 text-sm text-slate-500">No runs yet. Try an agent above.</p>}
        {runs.map((r) => (
          <Link key={r.id} href={`/dashboard/runs/${r.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50">
            <span className="text-sm font-medium">{AGENT_CATALOG.find((a) => a.id === r.agent_id)?.name ?? r.agent_id}</span>
            <span className="flex items-center gap-3 text-xs text-slate-500"><span className="hidden sm:inline">{when(r.created_at)}</span><StatusBadge status={r.status} /></span>
          </Link>
        ))}
      </div>
    </>
  );
}
