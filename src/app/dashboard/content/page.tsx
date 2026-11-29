"use client";
import { useEffect, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { Markdown } from "@/components/Markdown";
import { Empty, PageHeader, StatusBadge, when } from "@/components/ui";

interface Item { id: string; kind: string; channel: string | null; title: string | null; body: string; status: string; compliance_score: number | null; compliance_report: { verdict?: string } | null; scheduled_at: string | null; created_at: string }

/** Content library. Reads straight from Supabase with the anon key: RLS limits rows to your workspace. */
export default function ContentPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [kind, setKind] = useState("");

  useEffect(() => {
    const supabase = createBrowserSupabase();
    let q = supabase.from("content_items").select("*").order("created_at", { ascending: false }).limit(100);
    const org = typeof window !== "undefined" ? localStorage.getItem("mp_org") : null;
    if (org) q = q.eq("org_id", org);
    if (kind) q = q.eq("kind", kind);
    q.then(({ data }) => setItems((data as Item[]) ?? []));
  }, [kind]);

  async function approve(id: string) {
    const supabase = createBrowserSupabase();
    await supabase.from("content_items").update({ status: "approved" }).eq("id", id);
    setItems((xs) => xs?.map((x) => (x.id === id ? { ...x, status: "approved" } : x)) ?? null);
  }

  return (
    <>
      <PageHeader
        title="Content"
        subtitle="Drafts from the Content, Social and Email agents, with their compliance score."
        action={
          <select className="input sm:w-48" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {["blog", "landing_page", "ad_copy", "social_post", "email", "other"].map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}
          </select>
        }
      />
      {items === null ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>No content yet. Run the Content, Social or Email agent.</Empty> : (
        <div className="space-y-3">
          {items.map((i) => (
            <article key={i.id} className="card p-4">
              <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpen(open === i.id ? null : i.id)}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{i.title ?? i.body.slice(0, 80)}</span>
                  <span className="text-xs text-slate-500">{i.kind.replace("_", " ")}{i.channel ? ` · ${i.channel}` : ""} · {when(i.created_at)}</span>
                </span>
                <span className="flex items-center gap-2">
                  {i.compliance_score != null && (
                    <span className={`badge ${i.compliance_report?.verdict === "block" ? "bg-red-50 text-red-700" : i.compliance_report?.verdict === "revise" ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-700"}`}>
                      QA {i.compliance_score}
                    </span>
                  )}
                  <StatusBadge status={i.status} />
                </span>
              </button>
              {open === i.id && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <Markdown>{i.body}</Markdown>
                  {i.status === "in_review" && i.compliance_report?.verdict !== "block" && (
                    <button className="btn-primary mt-4" onClick={() => approve(i.id)}>Mark approved</button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
