"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import {
  BadgeCheck, Bot, BrainCircuit, Radar, ChartNoAxesCombined, CreditCard, FileText, LayoutDashboard, ListChecks, LogOut,
  Menu, Rocket, Settings, Sparkles, Users, Workflow, X
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/browser";

interface Workspace { id: string; name: string; role: string; plan: string }

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/agents/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Rocket },
  { href: "/dashboard/agents/automation", label: "Automation", icon: Workflow },
  { href: "/dashboard/agents/geo", label: "AI Search (GEO)", icon: Radar },
  { href: "/dashboard/agents", label: "AI Agents", icon: Bot, exact: true },
  { href: "/dashboard/content", label: "Content AI", icon: FileText },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/approvals", label: "Approvals", icon: BadgeCheck },
  { href: "/dashboard/runs", label: "Run history", icon: ListChecks },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
  { href: "/dashboard/billing", label: "Plan & usage", icon: CreditCard }
];

/**
 * Responsive app shell (Layer 1): glass sidebar on desktop (lg+), slide-in drawer on
 * phones and tablets, AI Assistant card, safe-area padding for notched devices.
 */
export function Shell({ email, workspaces, guest = false, children }: {
  email: string; workspaces: Workspace[]; guest?: boolean; children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [org, setOrg] = useState<string>(workspaces[0]?.id ?? "");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mp_org");
      if (saved && workspaces.some((w) => w.id === saved)) setOrg(saved);
      else if (workspaces[0]) localStorage.setItem("mp_org", workspaces[0].id);
    } catch { /* storage unavailable */ }
  }, [workspaces]);

  useEffect(() => setOpen(false), [pathname]);

  const current = workspaces.find((w) => w.id === org) ?? workspaces[0];

  async function signOut() {
    await createBrowserSupabase().auth.signOut();
    router.push("/login");
  }

  const isActive = (href: string, exact?: boolean) => {
    if (href === "/dashboard") return pathname === href;
    if (exact) {
      // "AI Agents" stays lit on any agent page except the two with their own menu item
      return pathname === href || (pathname.startsWith(href + "/") && !/\/(analytics|automation|geo)$/.test(pathname));
    }
    return pathname === href || pathname.startsWith(href + "/");
  };

  const nav = (
    <nav className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-3 px-5 py-5">
        <span className="grid h-10 w-10 place-items-center rounded-xl text-white glow-icon"
          style={{ background: "linear-gradient(135deg,#6d4dff,#d946ef)", color: "#c084fc" }}>
          <BrainCircuit size={22} className="text-white" />
        </span>
        <span className="text-[15px] font-bold tracking-wide text-ink">AI MARKETING</span>
      </Link>

      {workspaces.length > 1 && (
        <div className="px-4 pb-3">
          <label className="sr-only" htmlFor="ws">Workspace</label>
          <select id="ws" className="input" value={org}
            onChange={(e) => {
              setOrg(e.target.value);
              try { localStorage.setItem("mp_org", e.target.value); } catch { /* ignore */ }
              router.refresh();
            }}>
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
      )}

      <ul className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map(({ href, label, icon: Icon, exact }) => {
          const active = isActive(href, exact);
          return (
            <li key={href}>
              <Link href={href}
                className={clsx(
                  "flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm transition",
                  active ? "font-semibold text-white" : "text-slate-600 hover:bg-white/5 hover:text-ink"
                )}
                style={active ? {
                  background: "linear-gradient(90deg, rgb(109 77 255 / .55), rgb(109 77 255 / .15))",
                  boxShadow: "inset 0 0 0 1px rgb(143 114 255 / .45), 0 0 24px -8px rgb(124 92 255 / .8)"
                } : undefined}>
                <Icon size={18} aria-hidden /> {label}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="m-3 rounded-2xl p-4 card-glow"
        style={{ background: "linear-gradient(160deg, rgb(109 77 255 / .35), rgb(217 70 239 / .12))" }}>
        <div className="flex items-center gap-2 font-semibold text-ink"><Sparkles size={16} /> AI Assistant</div>
        <p className="mt-2 text-sm text-slate-700">Hi! I&apos;m your AI marketing strategist. What should we grow today?</p>
        <Link href="/dashboard/agents/strategy" className="btn-primary mt-3 w-full">Ask AI</Link>
      </div>

      <div className="border-t border-slate-200 px-4 py-3 text-sm">
        <p className="truncate text-slate-700">{guest ? "Guest preview" : email}</p>
        <p className="text-xs capitalize text-slate-500">{current?.plan} plan · {current?.role}</p>
        <button onClick={signOut} className="mt-1 flex min-h-[40px] items-center gap-2 text-slate-600 hover:text-ink">
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 lg:block"
        style={{ background: "linear-gradient(180deg, rgb(10 14 44 / .92), rgb(6 9 32 / .92))", backdropFilter: "blur(14px)" }}>
        {nav}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 px-4 py-2 lg:hidden"
        style={{ background: "rgb(6 9 32 / .85)", backdropFilter: "blur(12px)" }}>
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="btn-ghost px-3"><Menu size={20} /></button>
        <span className="font-bold tracking-wide">AI MARKETING</span>
        <span className="w-11" />
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto shadow-2xl" style={{ background: "#070b26" }}>
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="btn-ghost absolute right-2 top-3 px-3"><X size={18} /></button>
            {nav}
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-[1400px] px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:py-8">
        {guest && (
          <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            You&apos;re viewing a guest preview. <Link href="/login" className="underline">Create a free account</Link> to run agents.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
