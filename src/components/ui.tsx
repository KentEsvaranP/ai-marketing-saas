"use client";
import clsx from "clsx";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const STATUS: Record<string, string> = {
  queued: "bg-slate-100 text-slate-700",
  planning: "bg-slate-100 text-slate-700",
  running: "bg-blue-50 text-blue-700",
  reviewing: "bg-blue-50 text-blue-700",
  awaiting_approval: "bg-amber-50 text-amber-800",
  pending: "bg-amber-50 text-amber-800",
  in_review: "bg-amber-50 text-amber-800",
  completed: "bg-green-50 text-green-700",
  executed: "bg-green-50 text-green-700",
  approved: "bg-green-50 text-green-700",
  published: "bg-green-50 text-green-700",
  scheduled: "bg-indigo-50 text-indigo-700",
  qualified: "bg-green-50 text-green-700",
  failed: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
  draft: "bg-slate-100 text-slate-700"
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={clsx("badge", STATUS[status] ?? "bg-slate-100 text-slate-700")}>{status.replace(/_/g, " ")}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-sm text-slate-500">{children}</div>;
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-label="Loading" />;
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
