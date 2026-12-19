"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight, ArrowUpRight, BadgeCheck, BarChart3, BrainCircuit, ChevronRight, CircleDollarSign, Mail, Megaphone,
  PieChart, PlugZap, Radar, Rocket, Search, Send, ShieldCheck, Target, Users, Zap
} from "lucide-react";
import { api } from "@/lib/api";
import { agentCard } from "@/agents/catalog";
import { AreaChart, Donut, Sparkline } from "@/components/charts";
import { CampaignLauncher } from "@/components/CampaignLauncher";
import { StatusBadge } from "@/components/ui";

interface Kpi { key: "visitors" | "conversions" | "revenue" | "roi"; label: string; value: number | null; changePct: number | null; series: number[] }
interface CampaignRow { platform: "google_ads" | "meta_ads" | "instagram" | "email"; name: string; status: "active" | "paused"; amountInr: number; changePct: number | null; share: number }
interface Dashboard {
  source: "live" | "sample";
  connected: { ga4: boolean; googleAds: boolean; metaAds: boolean };
  range: { start: string; end: string };
  kpis: Kpi[];
  trend: { labels: string[]; visitors: number[]; revenue: number[] };
  campaigns: CampaignRow[];
  audience: { label: string; value: number; color: string }[];
  pendingApprovals: number;
  hasBrand: boolean;
  recentRuns: { id: string; agent_id: string; status: string; created_at: string }[];
  geo: { visibilityPct: number; previousPct: number | null; answers: number; checkedAt: string; runId: string } | null;
  plan: string;
  usage: { used: number; limit: number };
}

/** Indian-style compact numbers: 1.2K, 3.4L (lakh), 2.1Cr (crore). */
function compact(n: number) {
  const a = Math.abs(n);
  if (a >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${(n / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

const KPI_STYLE: Record<Kpi["key"], { icon: typeof Users; color: string; bg: string }> = {
  visitors: { icon: Users, color: "#3b82f6", bg: "linear-gradient(135deg,#1d4ed8,#3b82f6)" },
  conversions: { icon: Target, color: "#a855f7", bg: "linear-gradient(135deg,#7c3aed,#c084fc)" },
  revenue: { icon: CircleDollarSign, color: "#22d3ee", bg: "linear-gradient(135deg,#0e7490,#22d3ee)" },
  roi: { icon: PieChart, color: "#e879f9", bg: "linear-gradient(135deg,#a21caf,#e879f9)" }
};

const PLATFORM: Record<CampaignRow["platform"], { label: string; bg: string; bar: string }> = {
  meta_ads: { label: "f", bg: "#1877f2", bar: "linear-gradient(90deg,#2563eb,#60a5fa)" },
  instagram: { label: "◎", bg: "linear-gradient(135deg,#f58529,#dd2a7b,#8134af)", bar: "linear-gradient(90deg,#7c3aed,#c084fc)" },
  google_ads: { label: "G", bg: "#ffffff", bar: "linear-gradient(90deg,#2563eb,#22d3ee)" },
  email: { label: "✉", bg: "linear-gradient(135deg,#a21caf,#e879f9)", bar: "linear-gradient(90deg,#c026d3,#f0abfc)" }
};

const WORKFLOW = [
  { icon: Zap, title: "Trigger", sub: "Goal or new lead", agent: "strategy", color: "#a855f7" },
  { icon: BrainCircuit, title: "AI research", sub: "Market & competitors", agent: "research", color: "#8b5cf6" },
  { icon: Users, title: "Segmentation", sub: "Audiences & leads", agent: "leads", color: "#6366f1" },
  { icon: Mail, title: "Personalization", sub: "Content, social, email", agent: "content", color: "#3b82f6" },
  { icon: ShieldCheck, title: "Compliance", sub: "Claims & brand check", agent: "compliance", color: "#e879f9" },
  { icon: Send, title: "Delivery", sub: "You approve, it sends", agent: "automation", color: "#d946ef" },
  { icon: BarChart3, title: "Analytics", sub: "Track & optimise", agent: "analytics", color: "#22d3ee" }
];

function Change({ v }: { v: number | null }) {
  if (v === null) return <span className="text-xs text-slate-500">–</span>;
  const up = v >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? "text-green-700" : "text-red-700"}`}><Icon size={14} />{Math.abs(v)}%</span>;
}

function SectionTitle({ children, href }: { children: React.ReactNode; href?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="text-sm font-bold uppercase tracking-wider text-ink">{children}</h2>
      {href && <Link href={href} className="text-sm text-brand-700 hover:underline">View all</Link>}
    </div>
  );
}

export default function Overview() {
  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api<Dashboard>("/api/dashboard").then(setD).catch((e) => setError(e.message)); }, []);

  if (error) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!d) return <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-36 animate-pulse" />)}</div>;

  const range = `${new Date(d.range.start).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${new Date(d.range.end).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  const revGrowth = d.kpis.find((k) => k.key === "revenue")?.changePct ?? null;
  const usagePct = Math.min(100, Math.round((d.usage.used / d.usage.limit) * 100));

  const recs = [
    ...(!d.connected.ga4 ? [{ icon: PlugZap, title: "Connect Google Analytics & Ads", sub: "Replace sample numbers with your real traffic and ROI", href: "/dashboard/settings" }] : []),
    ...(d.pendingApprovals > 0 ? [{ icon: BadgeCheck, title: `${d.pendingApprovals} action${d.pendingApprovals > 1 ? "s" : ""} waiting for approval`, sub: "Emails, posts or budget changes your agents prepared", href: "/dashboard/approvals" }] : []),
    ...(!d.hasBrand ? [{ icon: ShieldCheck, title: "Complete your brand profile", sub: "Every agent writes in your voice and follows your rules", href: "/dashboard/settings" }] : []),
    { icon: Megaphone, title: "Rebalance ad budget", sub: "Paid Advertising Agent finds wasted spend and winners", href: "/dashboard/agents/ads" },
    { icon: Mail, title: "Nurture warm leads by email", sub: "Email Marketing Agent drafts a personalised sequence", href: "/dashboard/agents/email" },
    { icon: Search, title: "Audit your landing page for SEO", sub: "SEO Agent rewrites title, meta and headings", href: "/dashboard/agents/seo" }
  ].slice(0, 3);

  const fmtKpi = (k: Kpi) =>
    k.value === null ? "–" : k.key === "revenue" ? `₹${compact(k.value)}` : k.key === "roi" ? `${k.value}%` : compact(k.value);

  return (
    <div className="space-y-5">
      {d.source === "sample" && (
        <div className="flex flex-col gap-2 rounded-xl border border-brand-500/40 bg-brand-50 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-slate-800"><b className="text-ink">Sample data.</b> Connect GA4, Google Ads or Meta Ads to see your real numbers here.</span>
          <Link href="/dashboard/settings" className="btn-ghost shrink-0 py-1.5">Connect now</Link>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ---------- Main column ---------- */}
        <div className="min-w-0 space-y-5">
          <section className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-bold uppercase tracking-wider">Marketing overview</h1>
              <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700">{range}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              {d.kpis.map((k) => {
                const s = KPI_STYLE[k.key];
                const Icon = s.icon;
                return (
                  <div key={k.key} className="rounded-2xl border border-slate-200 p-4" style={{ background: "rgb(5 9 32 / .45)" }}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full glow-icon" style={{ background: s.bg, color: s.color }}>
                        <Icon size={22} className="text-white" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-600">{k.label}</p>
                        <p className="text-2xl font-bold text-ink">{fmtKpi(k)}</p>
                        <Change v={k.changePct} />
                      </div>
                    </div>
                    <div className="mt-2"><Sparkline data={k.series} color={s.color} /></div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card relative p-5">
            <SectionTitle>AI-powered performance</SectionTitle>
            {revGrowth !== null && (
              <div className="absolute right-5 top-14 z-10 hidden rounded-xl border border-brand-500/60 px-4 py-2 text-center sm:block card-glow"
                style={{ background: "linear-gradient(135deg, rgb(37 99 235 / .55), rgb(109 77 255 / .45))" }}>
                <p className="text-2xl font-bold text-white">{revGrowth >= 0 ? "+" : ""}{revGrowth}%</p>
                <p className="text-xs text-slate-800">Revenue growth</p>
              </div>
            )}
            <AreaChart
              labels={d.trend.labels}
              format={(n) => compact(n)}
              series={[
                { name: "Revenue (₹)", color: "#c084fc", data: d.trend.revenue },
                { name: "Visitors", color: "#3b82f6", data: d.trend.visitors }
              ]}
            />
            <div className="mt-2 flex gap-5 text-xs text-slate-600">
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "#c084fc" }} />Revenue (₹)</span>
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "#3b82f6" }} />Visitors (relative scale)</span>
            </div>
          </section>

          <section className="card p-5">
            <SectionTitle>Your AI marketing workflow</SectionTitle>
            <ol className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
              {WORKFLOW.map((w, i) => {
                const Icon = w.icon;
                return (
                  <li key={w.title} className="flex shrink-0 snap-start items-center gap-3">
                    <Link href={`/dashboard/agents/${w.agent}`} className="group flex w-28 flex-col items-center text-center">
                      <span className="grid h-16 w-16 place-items-center rounded-2xl border transition group-hover:scale-105 glow-icon"
                        style={{ borderColor: `${w.color}88`, background: `linear-gradient(160deg, ${w.color}55, ${w.color}14)`, color: w.color }}>
                        <Icon size={26} className="text-white" />
                      </span>
                      <span className="mt-2 text-xs font-bold uppercase tracking-wide text-ink">{w.title}</span>
                      <span className="mt-0.5 text-xs text-slate-600">{w.sub}</span>
                    </Link>
                    {i < WORKFLOW.length - 1 && <span aria-hidden className="mb-10 h-px w-5 shrink-0" style={{ background: "linear-gradient(90deg,#8b5cf6,#22d3ee)" }} />}
                  </li>
                );
              })}
            </ol>
            <p className="mx-auto mt-3 max-w-md rounded-xl border border-brand-500/40 px-4 py-2 text-center text-sm card-glow" style={{ background: "rgb(109 77 255 / .12)" }}>
              <b className="text-ink">AI optimisation:</b> <span className="text-slate-700">each campaign step uses what earlier steps learned</span>
            </p>
          </section>

          <section className="card p-5">
            <SectionTitle>Give your AI team a goal</SectionTitle>
            <CampaignLauncher />
          </section>
        </div>

        {/* ---------- Right column ---------- */}
        <div className="min-w-0 space-y-5">
          <section className="card card-glow p-5">
            <SectionTitle href={d.geo ? `/dashboard/runs/${d.geo.runId}` : undefined}>AI search visibility</SectionTitle>
            {d.geo ? (
              <div className="flex items-center gap-4">
                <Donut
                  size={110}
                  segments={[
                    { label: "Recommended", value: d.geo.visibilityPct, color: "#22d3ee" },
                    { label: "Not mentioned", value: 100 - d.geo.visibilityPct, color: "#222d63" }
                  ]}
                  center={`${d.geo.visibilityPct}%`}
                  sub="of AI answers"
                />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-slate-800">AI assistants mentioned your brand in <b className="text-ink">{d.geo.visibilityPct}%</b> of {d.geo.answers} answers.</p>
                  {d.geo.previousPct !== null && (
                    <p className="mt-1"><Change v={d.geo.visibilityPct - d.geo.previousPct} /> <span className="text-xs text-slate-500">points vs previous check</span></p>
                  )}
                  <Link href="/dashboard/agents/geo" className="btn-ghost mt-3 py-1.5">Run new check</Link>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: "linear-gradient(135deg,#0e7490,#22d3ee)" }}><Radar size={20} /></span>
                <div className="text-sm">
                  <p className="text-slate-800">Do ChatGPT, Gemini and Perplexity recommend you, or your competitors?</p>
                  <Link href="/dashboard/agents/geo" className="btn-primary mt-3 py-1.5">Check my AI visibility</Link>
                </div>
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionTitle href={d.connected.googleAds || d.connected.metaAds ? "/dashboard/agents/ads" : undefined}>Top campaigns</SectionTitle>
            {d.campaigns.length === 0 ? (
              <p className="text-sm text-slate-600">No ad spend in the last 7 days.</p>
            ) : (
              <ul className="space-y-4">
                {d.campaigns.map((c) => {
                  const p = PLATFORM[c.platform];
                  return (
                    <li key={c.platform + c.name} className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg font-bold"
                        style={{ background: p.bg, color: c.platform === "google_ads" ? "#4285f4" : "#fff" }}>{p.label}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                          <p className="shrink-0 text-sm font-semibold text-ink">₹{compact(c.amountInr)}</p>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-xs">
                          <span className={`flex items-center gap-1.5 ${c.status === "active" ? "text-green-700" : "text-amber-800"}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />{c.status === "active" ? "Active" : "Paused"}
                          </span>
                          <Change v={c.changePct} />
                        </div>
                        <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                          <div className="h-1.5 rounded-full" style={{ width: `${Math.max(6, c.share * 100)}%`, background: p.bar }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <SectionTitle href="/dashboard/agents/analytics">Audience insights</SectionTitle>
            {d.audience.length === 0 ? (
              <p className="text-sm text-slate-600">Connect GA4 to see new vs returning visitors.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-5">
                <Donut segments={d.audience} center={`${d.audience[0].value}%`} sub={d.audience[0].label} />
                <ul className="min-w-[140px] flex-1 space-y-3 text-sm">
                  {d.audience.map((a) => (
                    <li key={a.label} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-slate-700"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />{a.label}</span>
                      <span className="font-semibold text-ink">{a.value}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionTitle href="/dashboard/agents">AI recommendations</SectionTitle>
            <ul className="divide-y divide-slate-200">
              {recs.map((r) => {
                const Icon = r.icon;
                return (
                  <li key={r.title}>
                    <Link href={r.href} className="flex items-center gap-3 py-3 hover:opacity-90">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: "linear-gradient(135deg,#2563eb,#7c3aed)" }}><Icon size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{r.title}</span>
                        <span className="block text-xs text-slate-600">{r.sub}</span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-slate-500" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card p-5">
            <SectionTitle href="/dashboard/runs">Recent agent runs</SectionTitle>
            <div className="mb-4">
              <div className="flex justify-between text-xs text-slate-600"><span>AI allowance today</span><span>{usagePct}%</span></div>
              <div className="mt-1.5 h-1.5 rounded-full bg-slate-100">
                <div className="h-1.5 rounded-full" style={{ width: `${usagePct}%`, background: "linear-gradient(90deg,#6d4dff,#d946ef)" }} />
              </div>
            </div>
            {d.recentRuns.length === 0 ? <p className="text-sm text-slate-600">No runs yet.</p> : (
              <ul className="space-y-2">
                {d.recentRuns.map((r) => (
                  <li key={r.id}>
                    <Link href={`/dashboard/runs/${r.id}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white/5">
                      <span className="truncate text-slate-800">{agentCard(r.agent_id)?.name.replace(" Agent", "") ?? r.agent_id}</span>
                      <StatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="card flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-brand-500/60 glow-icon" style={{ color: "#8b5cf6", background: "rgb(109 77 255 / .25)" }}>
            <Rocket size={24} className="text-white" />
          </span>
          <div>
            <p className="font-bold uppercase tracking-wide text-ink">Grow your business with AI</p>
            <p className="text-sm text-brand-700">Smarter marketing. Better results. Higher growth.</p>
          </div>
        </div>
        <Link href="/dashboard/agents/analytics" className="btn-ghost w-full sm:w-auto">View full report <ChevronRight size={16} /></Link>
      </section>
    </div>
  );
}
