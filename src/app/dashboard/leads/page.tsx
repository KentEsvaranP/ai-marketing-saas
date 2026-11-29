"use client";
import { useEffect, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";

interface Lead { id: string; company: string; domain: string | null; contact_title: string | null; fit_score: number | null; status: string; consent_basis: string; source: string | null; notes: string | null }

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[] | null>(null);

  useEffect(() => {
    const supabase = createBrowserSupabase();
    let q = supabase.from("leads").select("*").order("fit_score", { ascending: false }).limit(200);
    const org = localStorage.getItem("mp_org");
    if (org) q = q.eq("org_id", org);
    q.then(({ data }) => setLeads((data as Lead[]) ?? []));
  }, []);

  function exportCsv() {
    if (!leads) return;
    const head = ["company", "domain", "contact_title", "fit_score", "status", "consent_basis", "source"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [head.join(","), ...leads.map((l) => head.map((h) => esc((l as unknown as Record<string, unknown>)[h])).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "leads.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Leads" subtitle="Qualified prospects from the Lead Generation Agent. Business data only, with a lawful basis."
        action={<button className="btn-ghost" onClick={exportCsv} disabled={!leads?.length}>Export CSV</button>} />
      {leads === null ? <Empty>Loading…</Empty> : leads.length === 0 ? <Empty>No leads yet.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr><th className="p-3">Company</th><th className="p-3">Role to approach</th><th className="p-3">Fit</th><th className="p-3">Basis</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.map((l) => (
                <tr key={l.id}>
                  <td className="p-3"><p className="font-medium">{l.company}</p><p className="text-xs text-slate-500">{l.domain}</p></td>
                  <td className="p-3">{l.contact_title ?? "–"}</td>
                  <td className="p-3 font-semibold">{l.fit_score ?? "–"}</td>
                  <td className="p-3 text-xs">{l.consent_basis.replace(/_/g, " ")}</td>
                  <td className="p-3"><StatusBadge status={l.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
