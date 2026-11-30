"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import {
  BadgeCheck, Bot, CreditCard, FileText, LayoutDashboard, ListChecks, LogOut, Menu, Rocket, Settings, Users, X, Zap
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/browser";

interface Workspace { id: string; name: string; role: string; plan: string }

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Rocket },
  { href: "/dashboard/agents", label: "Agents", icon: Bot },
  { href: "/dashboard/approvals", label: "Approvals", icon: BadgeCheck },
  { href: "/dashboard/content", label: "Content", icon: FileText },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/runs", label: "Run history", icon: ListChecks },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
  { href: "/dashboard/billing", label: "Plan & usage", icon: CreditCard }
];

/**
 * Responsive app shell (Layer 1): fixed sidebar on desktop (lg+), slide-in drawer
 * on phones and tablets, bottom-safe padding for notched devices.
 */
export function Shell({ email, workspaces, guest, children }: { email: string; workspaces: Workspace[]; guest: boolean; children: React.ReactNode }) {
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

  const nav = (
    <nav className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-2 px-4 py-4 font-semibold">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Zap size={18} /></span>
        MarketPilot AI
      </Link>
      {workspaces.length > 1 && (
        <div className="px-3 pb-2">
          <label className="sr-only" htmlFor="ws">Workspace</label>
          <select
            id="ws"
            className="input"
            value={org}
            onChange={(e) => {
              setOrg(e.target.value);
              try { localStorage.setItem("mp_org", e.target.value); } catch { /* ignore */ }
              router.refresh();
            }}
          >
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
      )}
      <ul className="flex-1 space-y-1 overflow-y-auto px-2">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={clsx(
                  "flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm",
                  active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100"
                )}
              >
                <Icon size={18} aria-hidden /> {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-slate-200 p-3 text-sm">
        <p className="truncate text-slate-700">{email}</p>
        <p className="text-xs capitalize text-slate-500">{current?.plan} plan · {current?.role}</p>
        <button onClick={signOut} className="mt-2 flex min-h-[44px] items-center gap-2 text-slate-600 hover:text-ink">
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white lg:block">{nav}</aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur lg:hidden">
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="btn-ghost px-3"><Menu size={20} /></button>
        <span className="font-semibold">MarketPilot AI</span>
        <span className="w-11" />
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-2 top-2 btn-ghost px-3"><X size={18} /></button>
            {nav}
          </aside>
        </div>
      )}
  {guest && (
    <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      You're viewing a guest preview. <a href="/login" className="underline">Create a free account</a> to run agents.
    </div>
  )}      

      <main className="mx-auto max-w-6xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
