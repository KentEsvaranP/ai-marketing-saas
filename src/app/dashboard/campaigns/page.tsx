"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { agentCard } from "@/agents/catalog";
import { CampaignLauncher } from "@/components/CampaignLauncher";
import { Empty, PageHeader, StatusBadge, when } from "@/components/ui";

interface Campaign {
  id: string; name: string; goal: string; status: string; created_at: string;
  plan: { steps: { agent: string; instruction: string }[] } | null;
  agent_runs: { id: string; agent_id: string; status: string; created_at: string }[];
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api<{ campaigns: Campaign[] }>("/api/campaigns").then((r) => alive && setCampaigns(r.campaigns)).catch(() => {});
    load();
    const t = setInterval(load, 5000); // light polling; run pages use Realtime
    return () => { alive = false; clearInterval(t); };
  }, []);

  return (
    <>
      <PageHeader title="Campaigns" subtitle="One goal, many agents. Each step uses the work of the steps before it." />
      <div className="card mb-6 p-5"><CampaignLauncher /></div>
      {campaigns === null ? <Empty>Loading…</Empty> : campaigns.length === 0 ? <Empty>No campaigns yet.</Empty> : (
        <div className="space-y-4">
          {campaigns.map((c) => {
            const runs = [...c.agent_runs].sort((a, b) => a.created_at.localeCompare(b.created_at));
            return (
              <article key={c.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold">{c.name}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.goal}</p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {runs.map((r, i) => (
                    <li key={r.id}>
                      <Link href={`/dashboard/runs/${r.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm hover:border-brand-500">
                        <span className="min-w-0 truncate">{i + 1}. {agentCard(r.agent_id)?.name.replace(" Agent", "") ?? r.agent_id}</span>
                        <StatusBadge status={r.status} />
                      </Link>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-xs text-slate-500">{when(c.created_at)}</p>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
