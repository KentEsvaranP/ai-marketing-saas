import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { apiKeyFor } from "@/lib/integrations";
import { fetchJson, notConnected, str, ToolError } from "./util";

/** Strategy, Email, Lead Gen Agents: read CRM contacts (HubSpot private app token). */
export const hubspotSearchContacts: ToolDef<{ query?: string; lifecycle_stage?: string; limit?: number }> = {
  name: "hubspot_search_contacts",
  description: "Search CRM (HubSpot) contacts. Returns name, company, job title, lifecycle stage, email and whether they opted in to marketing email. Use for segmentation and personalisation.",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string", description: "Free-text search" },
      lifecycle_stage: { type: "string", enum: ["subscriber", "lead", "marketingqualifiedlead", "salesqualifiedlead", "opportunity", "customer"] },
      limit: { type: "integer", maximum: 100 }
    }
  },
  risk: "read",
  async run(a, ctx) {
    const token = await apiKeyFor(ctx.orgId, "hubspot");
    if (!token) return notConnected("HubSpot CRM");
    const j = await fetchJson<{ total: number; results: { id: string; properties: Record<string, string | null> }[] }>(
      "https://api.hubapi.com/crm/v3/objects/contacts/search",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          query: a.query ? str(a.query, 200) : undefined,
          limit: Math.min(100, Number(a.limit) || 50),
          properties: ["firstname", "lastname", "email", "company", "jobtitle", "lifecyclestage", "hs_email_optout"],
          filterGroups: a.lifecycle_stage
            ? [{ filters: [{ propertyName: "lifecyclestage", operator: "EQ", value: a.lifecycle_stage }] }]
            : []
        })
      }
    );
    return {
      ok: true,
      total: j.total,
      contacts: j.results.map((c) => ({
        id: c.id,
        name: [c.properties.firstname, c.properties.lastname].filter(Boolean).join(" "),
        company: c.properties.company, title: c.properties.jobtitle, stage: c.properties.lifecyclestage,
        email: c.properties.email,
        marketingOptIn: c.properties.hs_email_optout !== "true"
      }))
    };
  }
};

/** Lead Gen Agent: company enrichment with permitted business data only (Apollo org enrich). */
/** Fields we read from Apollo's organization enrichment response. */
interface ApolloOrganization {
  name?: string; industry?: string; estimated_num_employees?: number;
  city?: string; country?: string; founded_year?: number; short_description?: string;
  linkedin_url?: string; technology_names?: string[];
}

export const enrichCompany: ToolDef<{ domain: string }> = {
  name: "enrich_company",
  description: "Enrich a company by its domain with firmographics (industry, size, location, description, tech, LinkedIn). Business data only; no personal data about individuals.",
  input_schema: { type: "object", properties: { domain: { type: "string" } }, required: ["domain"] },
  risk: "read",
  async run(a, ctx) {
    const key = await apiKeyFor(ctx.orgId, "apollo");
    if (!key) return notConnected("Company enrichment (Apollo)");
    const domain = str(a.domain, 200).replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new ToolError("Invalid domain");
    const j = await fetchJson<{ organization?: ApolloOrganization }>(
      `https://api.apollo.io/api/v1/organizations/enrich?domain=${encodeURIComponent(domain)}`,
      { headers: { "x-api-key": key, Accept: "application/json" } }
    );
    const o: ApolloOrganization = j.organization ?? {};
    return {
      ok: true,
      company: {
        name: o.name, domain, industry: o.industry, employees: o.estimated_num_employees,
        city: o.city, country: o.country, founded: o.founded_year, description: o.short_description,
        linkedin: o.linkedin_url, technologies: (o.technology_names ?? []).slice(0, 15)
      }
    };
  }
};

type LeadArgs = {
  company: string; domain?: string; contact_name?: string; contact_title?: string;
  business_email?: string; source: string; fit_score: number; notes?: string;
  consent_basis: "consent" | "legitimate_interest" | "public_business_data";
};

/** Lead Gen Agent: store a qualified lead with its lawful basis (DPDP / GDPR). */
export const saveLead: ToolDef<LeadArgs> = {
  name: "save_lead",
  description: "Save a qualified prospect to the workspace lead list with a 0-100 fit score, where it came from, and the lawful basis for holding the data. Never save personal emails (gmail etc.) or personal phone numbers.",
  input_schema: {
    type: "object",
    properties: {
      company: { type: "string" }, domain: { type: "string" },
      contact_name: { type: "string" }, contact_title: { type: "string" },
      business_email: { type: "string" }, source: { type: "string", description: "URL or system the data came from" },
      fit_score: { type: "integer", minimum: 0, maximum: 100 }, notes: { type: "string" },
      consent_basis: { type: "string", enum: ["consent", "legitimate_interest", "public_business_data"] }
    },
    required: ["company", "source", "fit_score", "consent_basis"]
  },
  risk: "write",
  async run(a, ctx) {
    const email = a.business_email?.trim().toLowerCase();
    if (email && /@(gmail|yahoo|hotmail|outlook|icloud|rediffmail|proton(mail)?)\./.test(email)) {
      throw new ToolError("Personal email domains are not allowed for B2B leads");
    }
    const { data, error } = await adminClient().from("leads").insert({
      org_id: ctx.orgId, company: str(a.company, 200), domain: str(a.domain, 200) || null,
      contact_name: str(a.contact_name, 120) || null, contact_title: str(a.contact_title, 120) || null,
      business_email: email || null, source: str(a.source, 500),
      fit_score: Math.max(0, Math.min(100, Math.round(Number(a.fit_score)))),
      consent_basis: a.consent_basis, notes: str(a.notes, 2000) || null, status: "qualified"
    }).select("id").single();
    if (error) throw error;
    return { ok: true, id: data.id };
  }
};
