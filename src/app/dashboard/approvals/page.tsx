"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { agentCard } from "@/agents/catalog";
import { Empty, ErrorNote, PageHeader, StatusBadge, when } from "@/components/ui";

interface Approval {
  id: string; run_id: string; tool: string; summary: string; args: Record<string, unknown>;
  status: string; result: unknown; created_at: string; agent_runs: { agent_id: string } | null;
}

const TABS = ["pending", "executed", "failed", "rejected"] as const;

/** Human-in-the-loop queue (Layer 8): every external action is reviewed here before it runs. */
export default function ApprovalsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [items, setItems] = useState<Approval[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => api<{ approvals: Approval[] }>(`/api/approvals?status=${tab}`).then((r) => setItems(r.approvals)).catch((e) => setError(e.message));
  useEffect(() => { setItems(null); load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(id: string, decision: "approve" | "reject") {
    if (decision === "approve" && !confirm("This will run the action for real (send / publish / change budget). Continue?")) return;
    setBusy(id); setError(null);
    try {
      const r = await api<{ status: string; error?: string }>(`/api/approvals/${id}`, { method: "POST", body: JSON.stringify({ decision }) });
      if (r.status === "failed") setError(`Action failed: ${r.error}`);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Approvals" subtitle="Agents propose. Owners and admins decide." />
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={t === tab ? "btn-primary" : "btn-ghost"}>{t}</button>
        ))}
      </div>
      <ErrorNote message={error} />
      {items === null ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>Nothing here.</Empty> : (
        <div className="mt-4 space-y-4">
          {items.map((a) => (
            <article key={a.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">{agentCard(a.agent_runs?.agent_id ?? "")?.name ?? "Agent"} · {when(a.created_at)}</p>
                  <h2 className="mt-1 font-semibold">{a.summary}</h2>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-slate-600">Exact details</summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(a.args, null, 2)}</pre>
                {a.result != null && <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-slate-100 p-3 text-xs">{JSON.stringify(a.result, null, 2)}</pre>}
              </details>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                {a.status === "pending" && (
                  <>
                    <button className="btn-primary" disabled={busy === a.id} onClick={() => decide(a.id, "approve")}>Approve & run</button>
                    <button className="btn-ghost" disabled={busy === a.id} onClick={() => decide(a.id, "reject")}>Reject</button>
                  </>
                )}
                <Link href={`/dashboard/runs/${a.run_id}`} className="btn-ghost">Open run</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
