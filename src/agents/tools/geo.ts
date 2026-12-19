import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { complete, modelFor } from "@/lib/llm";
import { cached } from "@/lib/cache";
import { cacheKey } from "@/lib/cacheKey";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import { aggregate, analyzeMentions, type Entity, type MentionResult } from "@/agents/geo/analyze";
import { fetchJson, str, ToolError } from "./util";

/**
 * GEO Agent tool: ask AI assistants a set of buyer questions and record whether the
 * brand and its competitors are recommended. Answers are cached 24h per engine+question
 * (Layer 10) so re-runs on the same day cost nothing.
 *
 * Engines:
 *  - claude      always available (platform key), answers from model knowledge
 *  - openai      if OPENAI_API_KEY is set, model knowledge
 *  - gemini      if GEMINI_API_KEY is set, model knowledge
 *  - perplexity  if PERPLEXITY_API_KEY is set, LIVE web search with citations
 * API answers approximate the consumer apps; they are directional, not identical.
 */
type Engine = "claude" | "openai" | "gemini" | "perplexity";
interface Answer { text: string; citations: string[] }

const SYSTEM = "You are a helpful assistant. Answer the question the way you normally would for a consumer, naming specific companies, products or services where that helps.";

function availableEngines(): Engine[] {
  const out: Engine[] = ["claude"];
  if (env.openaiKey()) out.push("openai");
  if (env.geminiKey()) out.push("gemini");
  if (env.perplexityKey()) out.push("perplexity");
  return out;
}

async function ask(engine: Engine, question: string, ctx: { orgId: string; userId: string; runId: string }): Promise<Answer> {
  switch (engine) {
    case "claude": {
      const text = await complete(
        { model: modelFor("fast"), system: SYSTEM, maxTokens: 700, temperature: 0.3, messages: [{ role: "user", content: question }] },
        { orgId: ctx.orgId, userId: ctx.userId, runId: ctx.runId, agentId: "geo" }
      );
      return { text, citations: [] };
    }
    case "openai": {
      const j = await fetchJson<{ choices: { message: { content: string } }[] }>("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.openaiKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: env.openaiGeoModel(), max_tokens: 700, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: question }] })
      }, 45_000);
      return { text: j.choices?.[0]?.message?.content ?? "", citations: [] };
    }
    case "gemini": {
      const j = await fetchJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiGeoModel())}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": env.geminiKey(), "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: [{ role: "user", parts: [{ text: question }] }],
            generationConfig: { maxOutputTokens: 700 }
          })
        }, 45_000);
      return { text: (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join(""), citations: [] };
    }
    case "perplexity": {
      const j = await fetchJson<{ choices: { message: { content: string } }[]; citations?: string[] }>("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.perplexityKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: env.perplexityGeoModel(), max_tokens: 700, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: question }] })
      }, 60_000);
      return { text: j.choices?.[0]?.message?.content ?? "", citations: j.citations ?? [] };
    }
  }
}

type Args = {
  questions: string[];
  competitors?: { name: string; domain?: string }[];
  brand_name?: string;
  brand_aliases?: string[];
  region?: string;
  engines?: Engine[];
};

export const aiVisibilityCheck: ToolDef<Args> = {
  name: "ai_visibility_check",
  description: "Ask AI assistants (Claude always; ChatGPT, Gemini and Perplexity when configured) up to 10 buyer questions and measure whether the brand and its competitors are recommended. Returns visibility %, share of voice, average rank, per-question results and the websites AI cites. Results are saved for trend tracking. Call ONCE per run with all questions.",
  input_schema: {
    type: "object",
    properties: {
      questions: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 10, description: "Realistic questions a buyer would ask an AI assistant" },
      competitors: {
        type: "array", maxItems: 8,
        items: { type: "object", properties: { name: { type: "string" }, domain: { type: "string" } }, required: ["name"] }
      },
      brand_name: { type: "string", description: "Override the brand name from the brand profile" },
      brand_aliases: { type: "array", items: { type: "string" }, maxItems: 5 },
      region: { type: "string", description: "e.g. Chennai, India. Added to questions that lack a location." },
      engines: { type: "array", items: { type: "string", enum: ["claude", "openai", "gemini", "perplexity"] } }
    },
    required: ["questions"]
  },
  risk: "read",
  async run(a, ctx) {
    const db = adminClient();
    const { data: profile } = await db.from("brand_profiles").select("brand_name, website").eq("org_id", ctx.orgId).maybeSingle();
    const brandName = str(a.brand_name || profile?.brand_name, 120).trim();
    if (!brandName) throw new ToolError("No brand name. Ask the user to complete Settings → Brand profile, or pass brand_name.");
    const brand: Entity = { name: brandName, domain: profile?.website ?? null, aliases: (a.brand_aliases ?? []).map((x) => str(x, 80)) };
    const competitors: Entity[] = (a.competitors ?? []).slice(0, 8).map((c) => ({ name: str(c.name, 80), domain: c.domain ? str(c.domain, 200) : null }));

    const questions = (a.questions ?? []).map((q) => str(q, 300).trim()).filter(Boolean).slice(0, 10);
    if (!questions.length) throw new ToolError("At least one question is required");
    const available = availableEngines();
    const engines = (a.engines?.length ? a.engines.filter((e) => available.includes(e)) : available).slice(0, 4);
    const region = a.region ? str(a.region, 80) : "";

    const rows: { engine: Engine; question: string; result: MentionResult; excerpt: string }[] = [];
    const errors: string[] = [];

    // Engines in parallel, questions sequential per engine (gentle on provider rate limits)
    await Promise.all(engines.map(async (engine) => {
      for (const q of questions) {
        const prompt = region && !q.toLowerCase().includes(region.toLowerCase().split(",")[0]) ? `${q} (I'm in ${region})` : q;
        try {
          const { value } = await cached(cacheKey("geo-answer", "v1", null, engine, prompt), 24 * 3600, () => ask(engine, prompt, ctx));
          const result = analyzeMentions(value.text, brand, competitors, value.citations);
          rows.push({ engine, question: q, result, excerpt: value.text.slice(0, 400) });
        } catch (e) {
          errors.push(`${engine}: ${e instanceof Error ? e.message.slice(0, 160) : "failed"}`);
          log.warn("geo_engine_failed", { orgId: ctx.orgId, engine, err: String(e) });
        }
      }
    }));
    if (!rows.length) throw new ToolError(`No AI engine answered. ${errors.join(" | ")}`);

    const { error } = await db.from("geo_checks").insert(rows.map((r) => ({
      org_id: ctx.orgId, run_id: ctx.runId, engine: r.engine, question: r.question,
      brand_mentioned: r.result.brandMentioned, brand_rank: r.result.brandRank,
      competitors_mentioned: r.result.competitorsMentioned, cited_domains: r.result.citedDomains,
      answer_excerpt: r.excerpt
    })));
    if (error) log.warn("geo_checks_insert_failed", { err: error.message });

    const names = competitors.map((c) => c.name);
    return {
      ok: true,
      brand: brandName,
      engines,
      enginesNotConfigured: (["openai", "gemini", "perplexity"] as Engine[]).filter((e) => !available.includes(e)),
      overall: aggregate(rows.map((r) => r.result), brandName, names),
      byEngine: Object.fromEntries(engines.map((e) => [e, aggregate(rows.filter((r) => r.engine === e).map((r) => r.result), brandName, names)])),
      perQuestion: rows.map((r) => ({
        engine: r.engine, question: r.question, brandMentioned: r.result.brandMentioned, brandRank: r.result.brandRank,
        ranking: r.result.ranking, citedDomains: r.result.citedDomains.slice(0, 5), excerpt: r.excerpt.slice(0, 250)
      })),
      errors,
      note: "AI answers vary between runs and API answers can differ from the consumer apps. Treat as directional and track the trend over weeks."
    };
  }
};
