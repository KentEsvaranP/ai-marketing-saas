import Link from "next/link";
import { AGENT_CATALOG } from "@/agents/catalog";
import { AgentIcon } from "@/components/Icon";

export const metadata = { title: "Agents" };

export default function AgentsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Agents</h1>
      <p className="mt-1 text-sm text-slate-600">Twelve specialists. Each has its own tools, limits and review rules.</p>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {AGENT_CATALOG.map((a) => (
          <Link key={a.id} href={`/dashboard/agents/${a.id}`} className="card flex flex-col p-5 hover:border-brand-500">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><AgentIcon name={a.icon} size={20} /></span>
              <h2 className="font-semibold leading-tight">{a.number}. {a.name}</h2>
            </div>
            <ul className="mt-3 flex-1 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {a.responsibilities.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-500">Tools: {a.exampleTools.join(", ")}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
