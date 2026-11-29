import "server-only";
import type { ToolDef } from "@/agents/types";
import { fetchWebpage, webSearch } from "./web";
import { searchBrandKnowledge } from "./knowledge";
import { ga4RunReport, gscSearchAnalytics } from "./google";
import { googleAdsPerformance, metaAdsInsights, proposeBudgetChange } from "./ads";
import { listContent, saveContent, wordpressCreateDraft } from "./content";
import { sendEmailCampaign } from "./email";
import { enrichCompany, hubspotSearchContacts, saveLead } from "./crm";
import { scheduleContent, scheduleSocialPost, triggerWorkflow } from "./automation";
import { checkCompliance } from "./compliance";

/** Central tool catalogue. Agents may only use the tools in their own allow-list (Layer 8). */
export const TOOLS: Record<string, ToolDef<any>> = Object.fromEntries(
  [
    webSearch, fetchWebpage, searchBrandKnowledge,
    gscSearchAnalytics, ga4RunReport,
    googleAdsPerformance, metaAdsInsights, proposeBudgetChange,
    saveContent, listContent, wordpressCreateDraft,
    sendEmailCampaign,
    hubspotSearchContacts, enrichCompany, saveLead,
    triggerWorkflow, scheduleSocialPost, scheduleContent,
    checkCompliance
  ].map((t) => [t.name, t])
);

export function toolsFor(names: string[]): ToolDef<any>[] {
  return names.map((n) => {
    const t = TOOLS[n];
    if (!t) throw new Error(`Unknown tool in agent allow-list: ${n}`);
    return t;
  });
}
