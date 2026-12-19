"use client";
import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { agentCard } from "@/agents/catalog";
import { Markdown } from "@/components/Markdown";
import { Empty, ErrorNote, StatusBadge, inr, when } from "@/components/ui";

interface Run { id: string; agent_id: string; status: string; output: string | null; error: string | null; input: Record<string, string>; tokens_in: number; tokens_out: number; cost_inr: number; model: string | null; prompt_version: string | null; created_at: string }
interface Evt { id: number; type: string; payload: { tool?: string } & Record<string, unknown> }
interface Approval { id: string; summary: string; status: string }

/** Run detail with live progress via Supabase Realtime (works for queued/background runs). */
export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<Evt[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => api<{ run: Run; events: Evt[]; approvals: Approval[] }>(`/api/runs/${id}`)
      .then((r) => { setRun(r.run); setEvents(r.events ?? []); setApprovals(r.approvals ?? []); })
      .catch((e) => setError(e.message));
    load();
    const supabase = createBrowserSupabase();
    const channel = supabase
      .channel(`run-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "run_events", filter: `run_id=eq.${id}` }, (p) => {
        const e = p.new as Evt;
        setEvents((prev) => (prev.some((x) => x.id === e.id) ? prev : [...prev, e]));
        if (e.type === "status" || e.type === "error") load();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id]);

  const liveText = useMemo(() => events.filter((e) => e.type === "text").map((e) => e.payload.delta).join(""), [events]);
  const tools = events.filter((e) => e.type === "tool_call");

  if (error) return <ErrorNote message={error} />;
  if (!run) return <Empty>Loading…</Empty>;
  const card = agentCard(run.agent_id);
  const body = run.output ?? liveText;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="card min-w-0 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold">{card?.name ?? run.agent_id}</h1>
          <StatusBadge status={run.status} />
        </div>
        {run.error && <ErrorNote message={run.error} />}
        {body ? <Markdown>{body}</Markdown> : <p className="text-sm text-slate-500">Waiting for the agent to start…</p>}
      </section>
      <aside className="space-y-4">
        <div className="card p-4 text-sm">
          <h2 className="mb-2 font-semibold">Details</h2>
          <dl className="space-y-1 text-slate-600">
            <div className="flex justify-between gap-2"><dt>Started</dt><dd>{when(run.created_at)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Tokens</dt><dd>{(run.tokens_in + run.tokens_out).toLocaleString("en-IN")}</dd></div>
            <div className="flex justify-between gap-2"><dt>Cost</dt><dd>{inr(Number(run.cost_inr))}</dd></div>
            <div className="flex justify-between gap-2"><dt>Model</dt><dd className="truncate">{run.model ?? "–"}</dd></div>
            <div className="flex justify-between gap-2"><dt>Prompt</dt><dd className="truncate">{run.prompt_version ?? "–"}</dd></div>
          </dl>
        </div>
        <div className="card p-4 text-sm">
          <h2 className="mb-2 font-semibold">Brief</h2>
          {Object.entries(run.input).filter(([k]) => k !== "step").map(([k, v]) => <p key={k} className="mb-2 break-words text-slate-600"><b className="capitalize">{k}:</b> {v}</p>)}
        </div>
        {tools.length > 0 && (
          <div className="card p-4 text-sm">
            <h2 className="mb-2 font-semibold">Tools used ({tools.length})</h2>
            <ul className="space-y-1">{tools.map((t) => <li key={t.id}><code>{t.payload.tool}</code></li>)}</ul>
          </div>
        )}
        {approvals.length > 0 && (
          <div className="card p-4 text-sm">
            <h2 className="mb-2 font-semibold">Approvals</h2>
            <ul className="space-y-2">{approvals.map((a) => <li key={a.id} className="flex items-start justify-between gap-2"><span>{a.summary}</span><StatusBadge status={a.status} /></li>)}</ul>
            <Link href="/dashboard/approvals" className="mt-3 inline-block text-brand-600 underline">Go to approvals</Link>
          </div>
        )}
      </aside>
    </div>
  );
}
