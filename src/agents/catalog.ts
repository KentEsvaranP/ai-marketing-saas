import type { AgentId } from "@/lib/plans";
import type { InputField } from "./types";

/**
 * PUBLIC agent catalogue: safe to ship to the browser (names, descriptions, form fields).
 * System prompts and tool allow-lists live in definitions.ts (server-only) (Layer 2).
 */
export interface AgentCard {
  id: AgentId;
  number: number;
  name: string;
  tagline: string;
  icon: string;
  responsibilities: string[];
  exampleTools: string[];
  inputFields: InputField[];
}

const brief = (placeholder: string): InputField => ({
  name: "brief", label: "What do you need?", type: "textarea", required: true, maxLength: 4000, placeholder
});

export const AGENT_CATALOG: AgentCard[] = [
  {
    id: "strategy", number: 1, name: "Marketing Strategy Agent", icon: "Compass",
    tagline: "Builds a go-to-market plan, audiences and channel mix",
    responsibilities: ["Develop marketing strategies", "Identify target audiences", "Recommend channels"],
    exampleTools: ["LLMs", "CRM data", "analytics"],
    inputFields: [
      brief("e.g. Launch plan for our new D2C ayurvedic skincare line in Tier-1 and Tier-2 cities"),
      { name: "budget", label: "Monthly budget (₹)", type: "text", placeholder: "e.g. 2,00,000", maxLength: 40 },
      { name: "goal", label: "Primary goal", type: "select", options: ["Awareness", "Leads", "Sales", "Retention", "App installs"] }
    ]
  },
  {
    id: "research", number: 2, name: "Market Research Agent", icon: "Telescope",
    tagline: "Researches industries, trends, customer needs and opportunities",
    responsibilities: ["Research industries", "Track trends", "Map customer needs", "Spot market opportunities"],
    exampleTools: ["Web search APIs", "research tools"],
    inputFields: [
      brief("e.g. What is driving growth in India's B2B SaaS for clinics, and what do clinic owners struggle with?"),
      { name: "region", label: "Market / region", type: "text", placeholder: "e.g. India, Tamil Nadu, GCC", maxLength: 100 }
    ]
  },
  {
    id: "competitor", number: 3, name: "Competitor Analysis Agent", icon: "Swords",
    tagline: "Analyzes competitor websites, messaging, products and positioning",
    responsibilities: ["Analyze competitor websites", "Compare messaging", "Compare products & pricing", "Map positioning gaps"],
    exampleTools: ["Web search", "website extraction"],
    inputFields: [
      brief("e.g. How do we compare with these competitors and where can we win?"),
      { name: "competitors", label: "Competitor URLs (comma separated)", type: "textarea", maxLength: 1000, placeholder: "https://competitor-a.in, https://competitor-b.com" }
    ]
  },
  {
    id: "seo", number: 4, name: "SEO Agent", icon: "Search",
    tagline: "Keyword research, content gaps and on-page recommendations",
    responsibilities: ["Keyword research", "Content gap analysis", "On-page SEO recommendations"],
    exampleTools: ["Google Search Console", "SEO APIs"],
    inputFields: [
      brief("e.g. Find quick-win keywords and fix on-page issues for our pricing page"),
      { name: "url", label: "Page or site URL", type: "url", maxLength: 500, placeholder: "https://yourbrand.in/pricing" }
    ]
  },
  {
    id: "content", number: 5, name: "Content Marketing Agent", icon: "PenLine",
    tagline: "Writes blogs, articles, landing pages and marketing copy",
    responsibilities: ["Generate blogs & articles", "Write landing pages", "Write marketing copy"],
    exampleTools: ["LLMs", "CMS APIs"],
    inputFields: [
      brief("e.g. 1,200-word blog on 'GST invoicing mistakes small businesses make' targeting 'gst invoice format'"),
      { name: "format", label: "Format", type: "select", options: ["Blog post", "Landing page", "Ad copy", "Product description", "Case study"] }
    ]
  },
  {
    id: "social", number: 6, name: "Social Media Agent", icon: "Megaphone",
    tagline: "Creates posts, captions, calendars and campaign variations",
    responsibilities: ["Create posts & captions", "Build content calendars", "Generate campaign variations"],
    exampleTools: ["Social media APIs"],
    inputFields: [
      brief("e.g. 2-week Diwali campaign calendar with 3 variations per post"),
      { name: "platforms", label: "Platforms", type: "text", placeholder: "Instagram, LinkedIn", maxLength: 200 }
    ]
  },
  {
    id: "ads", number: 7, name: "Paid Advertising Agent", icon: "BadgeIndianRupee",
    tagline: "Analyzes ad campaigns and recommends budget or targeting changes",
    responsibilities: ["Analyze advertising campaigns", "Recommend budget changes", "Recommend targeting changes"],
    exampleTools: ["Google Ads API", "Meta Marketing API"],
    inputFields: [
      brief("e.g. Which campaigns are wasting money this month and where should we move budget?"),
      { name: "days", label: "Look-back (days)", type: "select", options: ["7", "14", "30", "60", "90"] }
    ]
  },
  {
    id: "email", number: 8, name: "Email Marketing Agent", icon: "Mail",
    tagline: "Creates campaigns, segments audiences and personalizes messages",
    responsibilities: ["Create email campaigns", "Segment audiences", "Personalize messages"],
    exampleTools: ["Email marketing APIs", "CRM"],
    inputFields: [
      brief("e.g. 3-email win-back sequence for customers inactive for 90 days"),
      { name: "segment", label: "Audience / segment", type: "text", maxLength: 300, placeholder: "e.g. HubSpot customers, no purchase in 90 days" }
    ]
  },
  {
    id: "leads", number: 9, name: "Lead Generation Agent", icon: "Target",
    tagline: "Finds prospects, qualifies leads and enriches permitted business data",
    responsibilities: ["Find suitable prospects", "Qualify leads", "Enrich permitted business data"],
    exampleTools: ["CRM", "enrichment APIs"],
    inputFields: [
      brief("e.g. Find 15 mid-size logistics companies in Chennai and Bengaluru that fit our ICP"),
      { name: "icp", label: "Ideal customer profile", type: "textarea", maxLength: 1500, placeholder: "Industry, size, region, signals, disqualifiers" }
    ]
  },
  {
    id: "analytics", number: 10, name: "Analytics Agent", icon: "ChartLine",
    tagline: "Analyzes traffic, conversions, campaign performance and ROI",
    responsibilities: ["Analyze traffic", "Analyze conversions", "Report campaign performance", "Calculate ROI"],
    exampleTools: ["GA4", "advertising APIs", "data warehouse"],
    inputFields: [
      brief("e.g. Monthly performance report: which channels drove revenue and what was our ROAS?"),
      { name: "days", label: "Period (days)", type: "select", options: ["7", "28", "90"] }
    ]
  },
  {
    id: "automation", number: 11, name: "Marketing Automation Agent", icon: "Workflow",
    tagline: "Triggers workflows, schedules content and coordinates campaign tasks",
    responsibilities: ["Trigger workflows", "Schedule content", "Coordinate campaign tasks"],
    exampleTools: ["n8n", "workflow engines"],
    inputFields: [brief("e.g. Schedule all approved posts for next week and start the lead-nurture workflow for new MQLs")]
  },
  {
    id: "compliance", number: 12, name: "Compliance and Quality Agent", icon: "ShieldCheck",
    tagline: "Reviews brand consistency, factual claims, privacy and marketing policies",
    responsibilities: ["Review brand consistency", "Check factual claims", "Check privacy", "Enforce marketing policies"],
    exampleTools: ["Rules engine", "LLM evaluation"],
    inputFields: [
      brief("Paste the copy to review, or describe what to audit"),
      { name: "kind", label: "Content type", type: "select", options: ["blog", "landing_page", "ad_copy", "social_post", "email", "other"] }
    ]
  },
  {
    id: "geo", number: 13, name: "AI Search Visibility Agent", icon: "Radar",
    tagline: "Checks whether ChatGPT, Gemini, Claude & Perplexity recommend you, and fixes the gaps",
    responsibilities: ["Track brand mentions in AI answers", "Measure share of voice vs competitors", "Find the sources AI cites", "Plan content to get recommended"],
    exampleTools: ["Claude, ChatGPT, Gemini, Perplexity APIs", "web extraction"],
    inputFields: [
      brief("e.g. Do AI assistants recommend us when people ask for the best dental clinic software in Chennai?"),
      { name: "competitors", label: "Competitors (name or name | domain, one per line)", type: "textarea", maxLength: 1000, placeholder: "Practo | practo.com\nClinicia" },
      { name: "questions", label: "Buyer questions to test (optional, one per line)", type: "textarea", maxLength: 2000, placeholder: "Best clinic management software in India?\nPracto alternatives for small clinics" },
      { name: "region", label: "Market / region", type: "text", maxLength: 100, placeholder: "e.g. Chennai, India" }
    ]
  }
];

export const agentCard = (id: string) => AGENT_CATALOG.find((a) => a.id === id);
