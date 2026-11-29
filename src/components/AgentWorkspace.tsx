"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, Clock, Square, Wrench } from "lucide-react";
import { agentCard } from "@/agents/catalog";
import { streamAgent, type StreamEvent } from "@/lib/api";
import { AgentIcon } from "./Icon";
import { Markdown } from "./Markdown";
import { ErrorNote, Spinner } from "./ui";

interface Step { id: string; tool: string; ok?: boolean; kind: "tool" | "approval"; summary?: string }

/**
 * One agent's workspace: dynamic form from the catalogue, live streamed output,
 * tool-call timeline and approval notices (Layer 1: streaming + loading states).
 */
export function AgentWorkspace({ agentId }: { agentId: string }) {
  const card = agentCard(agentId)!;
  const [values, setValues] = useState<Record<string, string>>({});
  const [output, setOutput] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [status, setStatus] = useState<string>("idle");
  const [runId, setRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const running = status === "running" || status === "starting" || status === "reviewing";

  function onEvent(e: StreamEvent) {
    switch (e.type) {
      case "run": setRunId(e.payload.runId); break;
      case "text": setOutput((o) => o + e.payload.delta); break;
      case "status": setStatus(e.payload.status); break;
      case "tool_call": setSteps((s) => [...s, { id: e.payload.id, tool: e.payload.tool, kind: "tool" }]); break;
      case "tool_result": setSteps((s) => s.map((x) => (x.id === e.payload.id ? { ...x, ok: e.payload.ok } : x))); break;
      case "approval": setSteps((s) => [...s, { id: e.payload.approvalId, tool: e.payload.tool, kind: "approval", summary: e.payload.summary }]); break;
      case "error": setError(e.payload.message); setStatus("failed"); break;
    }
  }

  async function run(ev: React.FormEvent) {
    ev.preventDefault();
    setOutput(""); setSteps([]); setError(null); setRunId(null); setStatus("starting");
    abort.current = new AbortController();
    try {
      await streamAgent(agentId, values, onEvent, abort.current.signal);
      setStatus((s) => (s === "starting" || s === "running" || s === "reviewing" ? "completed" : s));
    } catch (err) {
      if ((err as Error).name === "AbortError") setStatus("stopped");
      else { setError((err as Error).message); setStatus("failed"); }
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <section>
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><AgentIcon name={card.icon} size={22} /></span>
          <div>
            <h1 className="text-xl font-semibold leading-tight">{card.name}</h1>
            <p className="text-sm text-slate-600">{card.tagline}</p>
          </div>
        </div>

        <form onSubmit={run} className="card mt-5 space-y-4 p-5">
          {card.inputFields.map((f) => (
            <div key={f.name}>
              <label className="label" htmlFor={f.name}>{f.label}{f.required && <span className="text-red-500"> *</span>}</label>
              {f.type === "textarea" ? (
                <textarea id={f.name} className="input min-h-32" required={f.required} maxLength={f.maxLength} placeholder={f.placeholder}
                  value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
              ) : f.type === "select" ? (
                <select id={f.name} className="input" value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
                  <option value="">Choose…</option>
                  {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input id={f.name} className="input" type={f.type === "url" ? "url" : "text"} required={f.required} maxLength={f.maxLength}
                  placeholder={f.placeholder} value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
              )}
            </div>
          ))}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={running}>{running ? <><Spinner /> Working…</> : "Run agent"}</button>
            {running && <button type="button" className="btn-ghost" onClick={() => abort.current?.abort()} aria-label="Stop"><Square size={16} /></button>}
          </div>
          <p className="text-xs text-slate-500">Sending, publishing and budget changes are never done automatically. They appear in Approvals.</p>
        </form>

        {steps.length > 0 && (
          <div className="card mt-4 p-4">
            <h2 className="mb-2 text-sm font-semibold">Activity</h2>
            <ol className="space-y-2 text-sm">
              {steps.map((s) => (
                <li key={s.id} className="flex items-start gap-2">
                  {s.kind === "approval" ? <Clock size={16} className="mt-0.5 shrink-0 text-amber-600" />
                    : s.ok === undefined ? <Wrench size={16} className="mt-0.5 shrink-0 animate-pulse text-slate-400" />
                    : s.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-green-600" />
                    : <CircleAlert size={16} className="mt-0.5 shrink-0 text-red-500" />}
                  <span className="min-w-0 break-words">
                    {s.kind === "approval" ? <>Needs approval: {s.summary} <Link className="text-brand-600 underline" href="/dashboard/approvals">Review</Link></> : <code>{s.tool}</code>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="card min-h-[50vh] p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">Output</h2>
          {runId && <Link href={`/dashboard/runs/${runId}`} className="text-sm text-brand-600 underline">Open run</Link>}
        </div>
        <ErrorNote message={error} />
        {!output && !running && !error && <p className="text-sm text-slate-500">Fill in the brief and run the agent. The answer streams here as it is written.</p>}
        {!output && running && <p className="flex items-center gap-2 text-sm text-slate-500"><Spinner /> Thinking and gathering data…</p>}
        {output && <Markdown>{output}</Markdown>}
        {status === "reviewing" && <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Spinner /> Compliance & Quality Agent is reviewing…</p>}
      </section>
    </div>
  );
}
