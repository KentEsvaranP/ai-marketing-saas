"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { agentCard } from "@/agents/catalog";
import { Empty, PageHeader, StatusBadge, inr, when } from "@/components/ui";

interface Run { id: string; agent_id: string; status: string; tokens_in: number; tokens_out: number; cost_inr: number; created_at: string; input: { brief?: string } }

export default function RunsPage() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  useEffect(() => { api<{ runs: Run[] }>("/api/runs?limit=100").then((r) => setRuns(r.runs)).catch(() => setRuns([])); }, []);

  return (
    <>
      <PageHeader title="Run history" subtitle="Every agent run with its tokens and cost (Layer 12 observability)." />
      {runs === null ? <Empty>Loading…</Empty> : runs.length === 0 ? <Empty>No runs yet.</Empty> : (
        <div className="card divide-y divide-slate-100">
          {runs.map((r) => (
            <Link key={r.id} href={`/dashboard/runs/${r.id}`} className="grid gap-1 p-4 hover:bg-slate-50 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="min-w-0">
                <p className="text-sm font-medium">{agentCard(r.agent_id)?.name ?? r.agent_id}</p>
                <p className="truncate text-xs text-slate-500">{r.input?.brief}</p>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>{(r.tokens_in + r.tokens_out).toLocaleString("en-IN")} tok</span>
                <span>{inr(Number(r.cost_inr))}</span>
                <span className="hidden md:inline">{when(r.created_at)}</span>
                <StatusBadge status={r.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
