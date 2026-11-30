import Link from "next/link";
import { AGENT_CATALOG } from "@/agents/catalog";
import { PLANS } from "@/lib/plans";
import { AgentIcon } from "@/components/Icon";
import { Check, ShieldCheck, Zap } from "lucide-react";

// Static marketing page: rendered on the server and cached at the CDN edge (Layers 1, 10).
export const revalidate = 3600;

export default function Landing() {
  return (
    <main>
      <header className="sticky top-0 z-30 border-b border-slate-200 backdrop-blur" style={{ background: "rgb(6 9 32 / .8)" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Zap size={18} /></span>
            MarketPilot AI
          </Link>
          <nav className="flex items-center gap-2">
            <a href="#pricing" className="hidden px-3 text-sm text-slate-600 hover:text-ink sm:inline">Pricing</a>
            <Link href="/login" className="btn-ghost">Log in</Link>
            <Link href="/login" className="btn-primary hidden sm:inline-flex">Start free</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-12 pt-14 text-center sm:px-6 sm:pt-20">
        <p className="badge mx-auto mb-4 bg-brand-50 text-brand-700">12 specialist AI agents · one workspace</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          Your full marketing team, run by AI agents
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg">
          Describe a goal. MarketPilot plans the campaign, researches the market, writes the content, schedules it,
          optimises your ad spend and reports ROI. Every risky action waits for your approval.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/login" className="btn-primary w-full sm:w-auto">Start free, no card needed</Link>
          <a href="#agents" className="btn-ghost w-full sm:w-auto">Meet the agents</a>
        </div>
      </section>

      <section id="agents" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-center text-2xl font-semibold sm:text-3xl">One agent for every marketing responsibility</h2>
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AGENT_CATALOG.map((a) => (
            <article key={a.id} className="card p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <AgentIcon name={a.icon} size={20} />
                </span>
                <h3 className="font-semibold leading-tight">{a.number}. {a.name}</h3>
              </div>
              <p className="mt-3 text-sm text-slate-600">{a.tagline}</p>
              <p className="mt-3 text-xs text-slate-500">Works with: {a.exampleTools.join(", ")}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="card grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
          {[
            ["Human-in-the-loop", "Emails, posts, workflow triggers and budget changes are only proposed. Your admins approve each one."],
            ["Compliance built in", "Every draft is checked for misleading claims, personal data, brand rules and unsubscribe requirements."],
            ["Your data stays yours", "Workspace isolation in the database, encrypted integration keys, and no training on your data."]
          ].map(([t, d]) => (
            <div key={t}>
              <ShieldCheck className="text-brand-600" />
              <h3 className="mt-2 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-center text-2xl font-semibold sm:text-3xl">Simple pricing in ₹</h2>
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((k) => {
            const p = PLANS[k];
            return (
              <div key={k} className={`card p-6 ${k === "pro" ? "ring-2 ring-brand-500" : ""}`}>
                <h3 className="font-semibold">{p.label}</h3>
                <p className="mt-2 text-3xl font-bold">₹{p.priceInr.toLocaleString("en-IN")}<span className="text-base font-normal text-slate-500">/month</span></p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  <li className="flex gap-2"><Check size={16} className="mt-0.5 text-brand-600" />{p.agents === "all" ? "All 12 agents" : `${p.agents.length} core agents`}</li>
                  <li className="flex gap-2"><Check size={16} className="mt-0.5 text-brand-600" />{(p.dailyTokens / 1000).toLocaleString("en-IN")}k AI tokens per day</li>
                  <li className="flex gap-2"><Check size={16} className="mt-0.5 text-brand-600" />{p.campaignsPerDay} multi-agent campaign{p.campaignsPerDay > 1 ? "s" : ""} per day</li>
                  <li className="flex gap-2"><Check size={16} className="mt-0.5 text-brand-600" />{p.seats} seat{p.seats > 1 ? "s" : ""}</li>
                </ul>
                <Link href="/login" className={`${k === "pro" ? "btn-primary" : "btn-ghost"} mt-6 w-full`}>Get started</Link>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">Prices exclude GST. Cancel any time.</p>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} MarketPilot AI · <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
      </footer>
    </main>
  );
}
