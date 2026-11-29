"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, PageHeader } from "@/components/ui";

interface Brand {
  brand_name?: string; website?: string; industry?: string; target_audience?: string; voice?: string;
  value_props?: string[]; banned_phrases?: string[]; required_disclaimers?: string[];
}

const toList = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

type FieldSpec = { name: string; label: string; secret?: boolean; placeholder?: string };
const INTEGRATIONS: { provider: string; title: string; agents: string; fields: FieldSpec[] }[] = [
  { provider: "tavily", title: "Web search (Tavily)", agents: "Research, Competitor, SEO, Leads", fields: [{ name: "apiKey", label: "API key", secret: true }] },
  { provider: "hubspot", title: "HubSpot CRM", agents: "Strategy, Email, Leads", fields: [{ name: "apiKey", label: "Private app token", secret: true }] },
  { provider: "resend", title: "Email sending (Resend)", agents: "Email", fields: [{ name: "apiKey", label: "API key", secret: true }] },
  { provider: "apollo", title: "Company enrichment (Apollo)", agents: "Leads", fields: [{ name: "apiKey", label: "API key", secret: true }] },
  { provider: "voyage", title: "Brand document search (Voyage AI)", agents: "All writing agents", fields: [{ name: "apiKey", label: "API key", secret: true }] },
  { provider: "meta_ads", title: "Meta Ads", agents: "Paid Ads, Analytics", fields: [{ name: "adAccountId", label: "Ad account id", placeholder: "act_1234567890" }, { name: "accessToken", label: "System user access token", secret: true }] },
  { provider: "google_ads", title: "Google Ads", agents: "Paid Ads, Analytics", fields: [{ name: "customerId", label: "Customer id", placeholder: "123-456-7890" }, { name: "loginCustomerId", label: "Manager (MCC) id, optional" }] },
  { provider: "google", title: "Search Console & GA4 ids", agents: "SEO, Analytics", fields: [{ name: "gscSiteUrl", label: "Search Console property", placeholder: "sc-domain:yourbrand.in" }, { name: "ga4PropertyId", label: "GA4 property id", placeholder: "123456789" }] },
  { provider: "wordpress", title: "WordPress (drafts only)", agents: "Content", fields: [{ name: "siteUrl", label: "Site URL", placeholder: "https://blog.yourbrand.in" }, { name: "username", label: "Username" }, { name: "appPassword", label: "Application password", secret: true }] },
  { provider: "n8n", title: "n8n automation", agents: "Automation, Social", fields: [{ name: "webhookBaseUrl", label: "Webhook base URL", placeholder: "https://n8n.yourbrand.in/webhook" }, { name: "signingSecret", label: "Signing secret (16+ chars)", secret: true }, { name: "allowedWorkflows", label: "Allowed workflows (comma separated)", placeholder: "social-publish,lead-nurture" }] }
];

export default function SettingsPage() {
  const [brand, setBrand] = useState<Brand>({});
  const [role, setRole] = useState("member");
  const [connected, setConnected] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ brand: Brand | null; role: string }>("/api/brand").then((r) => { setBrand(r.brand ?? {}); setRole(r.role); }).catch(() => {});
    api<{ integrations: { provider: string }[] }>("/api/integrations").then((r) => setConnected(new Set(r.integrations.map((i) => i.provider)))).catch(() => {});
  }, []);

  const canEdit = role === "owner" || role === "admin";

  async function saveBrand(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null); setMsg(null);
    try {
      await api("/api/brand", {
        method: "PUT",
        body: JSON.stringify({
          brand_name: f.get("brand_name"), website: f.get("website"), industry: f.get("industry"),
          target_audience: f.get("target_audience"), voice: f.get("voice"),
          value_props: toList(String(f.get("value_props") ?? "")),
          banned_phrases: toList(String(f.get("banned_phrases") ?? "")),
          required_disclaimers: toList(String(f.get("required_disclaimers") ?? ""))
        })
      });
      setMsg("Brand profile saved. Every agent uses it from the next run.");
    } catch (err) { setError((err as Error).message); }
  }

  async function saveIntegration(provider: string, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body: Record<string, string> = { provider };
    new FormData(form).forEach((v, k) => { if (String(v).trim()) body[k] = String(v).trim(); });
    setError(null); setMsg(null);
    try {
      await api("/api/integrations", { method: "POST", body: JSON.stringify(body) });
      setConnected((s) => new Set(s).add(provider));
      setMsg("Connected. Keys are encrypted and never shown again.");
      form.reset();
    } catch (err) { setError((err as Error).message); }
  }

  async function addDoc(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setError(null); setMsg(null);
    try {
      const r = await api<{ chunks: number }>("/api/knowledge", { method: "POST", body: JSON.stringify({ title: f.get("title"), text: f.get("text") }) });
      setMsg(`Document added (${r.chunks} searchable sections).`);
      form.reset();
    } catch (err) { setError((err as Error).message); }
  }

  return (
    <>
      <PageHeader title="Settings" subtitle={canEdit ? "Brand, knowledge and integrations for this workspace." : "Only owners and admins can change settings."} />
      {msg && <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">{msg}</p>}
      <ErrorNote message={error} />

      <form onSubmit={saveBrand} className="card mt-4 grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Brand profile</h2>
        {([["brand_name", "Brand name"], ["website", "Website"], ["industry", "Industry"], ["voice", "Brand voice"]] as const).map(([k, l]) => (
          <div key={k}><label className="label" htmlFor={k}>{l}</label><input id={k} name={k} className="input" defaultValue={brand[k] ?? ""} key={brand[k]} disabled={!canEdit} /></div>
        ))}
        <div className="sm:col-span-2"><label className="label" htmlFor="target_audience">Target audience</label><textarea id="target_audience" name="target_audience" className="input min-h-20" defaultValue={brand.target_audience ?? ""} key={brand.target_audience} disabled={!canEdit} /></div>
        {([["value_props", "Value propositions"], ["banned_phrases", "Banned phrases"], ["required_disclaimers", "Required disclaimers"]] as const).map(([k, l]) => (
          <div key={k}><label className="label" htmlFor={k}>{l} <span className="font-normal text-slate-500">(one per line)</span></label><textarea id={k} name={k} className="input min-h-24" defaultValue={(brand[k] ?? []).join("\n")} key={(brand[k] ?? []).join("|")} disabled={!canEdit} /></div>
        ))}
        {canEdit && <div className="sm:col-span-2"><button className="btn-primary">Save brand</button></div>}
      </form>

      {canEdit && (
        <form onSubmit={addDoc} className="card mt-6 space-y-3 p-5">
          <h2 className="font-semibold">Brand knowledge</h2>
          <p className="text-sm text-slate-600">Paste product sheets, FAQs or guidelines. Agents search them before writing.</p>
          <input name="title" className="input" placeholder="Document title" required maxLength={200} />
          <textarea name="text" className="input min-h-32" placeholder="Paste text (50 to 200,000 characters)" required minLength={50} maxLength={200000} />
          <button className="btn-primary">Add document</button>
        </form>
      )}

      <h2 className="mb-3 mt-8 font-semibold">Integrations</h2>
      <div className="card mb-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="font-medium">Google (Search Console, GA4, Google Ads)</p><p className="text-sm text-slate-600">Secure OAuth sign-in, read-only for Search Console and GA4.</p></div>
        {canEdit && <a className={connected.has("google") ? "btn-ghost" : "btn-primary"} href="/api/integrations/google/start">{connected.has("google") ? "Reconnect Google" : "Connect Google"}</a>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {INTEGRATIONS.map((i) => (
          <form key={i.provider} onSubmit={(e) => saveIntegration(i.provider, e)} className="card space-y-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-medium">{i.title}</p><p className="text-xs text-slate-500">Used by: {i.agents}</p></div>
              {connected.has(i.provider) && <span className="badge bg-green-50 text-green-700">Connected</span>}
            </div>
            {i.fields.map((f) => (
              <div key={f.name}>
                <label className="label" htmlFor={`${i.provider}-${f.name}`}>{f.label}</label>
                <input id={`${i.provider}-${f.name}`} name={f.name} className="input" type={f.secret ? "password" : "text"} autoComplete="off" placeholder={f.placeholder} disabled={!canEdit} />
              </div>
            ))}
            {canEdit && <button className="btn-ghost w-full">Save</button>}
          </form>
        ))}
      </div>
    </>
  );
}
