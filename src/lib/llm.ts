import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/lib/env";
import { adminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";

/**
 * The ONLY place the platform talks to the model provider (Layer 2: backend-only key).
 * - max_tokens on every call (Layer 2)
 * - prompt caching on the long, stable system prompt (Layer 10)
 * - exponential backoff on provider 429/529/5xx, then a fallback model (Layers 9, 11, 13)
 * - every call written to the usage ledger with tokens, cost and latency (Layers 3, 12)
 */
let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) {
    const helicone = env.heliconeKey();
    client = new Anthropic({
      apiKey: env.anthropicKey(),
      baseURL: env.anthropicBaseUrl(),
      maxRetries: 0, // we do our own backoff + fallback below
      timeout: 120_000,
      defaultHeaders: helicone ? { "Helicone-Auth": `Bearer ${helicone}` } : undefined
    });
  }
  return client;
}

export type ModelTier = "fast" | "primary";
export const modelFor = (tier: ModelTier) => (tier === "fast" ? env.modelFast() : env.modelPrimary());

export interface CallContext {
  orgId: string;
  userId: string;
  runId?: string;
  agentId?: string;
  requestId?: string;
}

export interface CallOptions {
  model: string;
  system: string;
  messages: Anthropic.MessageParam[];
  tools?: Anthropic.Tool[];
  toolChoice?: Anthropic.ToolChoice;
  maxTokens: number;
  temperature?: number;
  onText?: (delta: string) => void;
}

const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504, 529]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function costInr(tokensIn: number, tokensOut: number): number {
  return (tokensIn / 1e6) * env.priceInPerMTok() + (tokensOut / 1e6) * env.priceOutPerMTok();
}

async function once(opts: CallOptions, model: string): Promise<Anthropic.Message> {
  const params: Anthropic.MessageCreateParamsNonStreaming = {
    model,
    max_tokens: opts.maxTokens,
    temperature: opts.temperature ?? 0.4,
    // Stable content first + cache_control => provider prompt caching discount
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    messages: opts.messages,
    ...(opts.tools?.length ? { tools: opts.tools, ...(opts.toolChoice ? { tool_choice: opts.toolChoice } : {}) } : {})
  };
  if (!opts.onText) return anthropic().messages.create(params);
  const stream = anthropic().messages.stream(params);
  stream.on("text", (t) => opts.onText!(t));
  return stream.finalMessage();
}

export async function callModel(opts: CallOptions, ctx: CallContext): Promise<Anthropic.Message> {
  const started = Date.now();
  const attempts: { model: string; tries: number }[] = [
    { model: opts.model, tries: 3 },
    ...(env.modelFallback() && env.modelFallback() !== opts.model ? [{ model: env.modelFallback(), tries: 1 }] : [])
  ];

  let lastErr: unknown;
  for (const { model, tries } of attempts) {
    for (let i = 0; i < tries; i++) {
      let streamed = false;
      try {
        const msg = await once(
          { ...opts, onText: opts.onText ? (t) => { streamed = true; opts.onText!(t); } : undefined },
          model
        );
        await recordUsage(ctx, model, msg.usage, Date.now() - started);
        if (model !== opts.model) log.warn("llm_fallback_used", { ...ctx, primary: opts.model, fallback: model });
        return msg;
      } catch (err) {
        lastErr = err;
        const status = err instanceof Anthropic.APIError ? err.status : undefined;
        const retryable = status === undefined || RETRYABLE.has(status);
        log.warn("llm_call_failed", { ...ctx, model, attempt: i + 1, status, err: String(err) });
        // Do not retry mid-stream: the user already saw partial text.
        if (!retryable || streamed) throw err;
        const backoff = Math.min(8000, 1000 * 2 ** i) + Math.floor(Math.random() * 250);
        await sleep(backoff);
      }
    }
  }
  throw lastErr;
}

async function recordUsage(ctx: CallContext, model: string, usage: Anthropic.Usage, latencyMs: number) {
  const tokensIn =
    usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const tokensOut = usage.output_tokens;
  const cost = costInr(usage.input_tokens + (usage.cache_creation_input_tokens ?? 0), tokensOut)
    + costInr(usage.cache_read_input_tokens ?? 0, 0) * 0.1; // cache reads are heavily discounted
  log.info("llm_call", {
    ...ctx, model, tokensIn, tokensOut, cacheRead: usage.cache_read_input_tokens ?? 0, latencyMs, costInr: cost
  });
  const { error } = await adminClient().from("usage_events").insert({
    org_id: ctx.orgId,
    user_id: ctx.userId,
    run_id: ctx.runId ?? null,
    agent_id: ctx.agentId ?? null,
    model,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
    cost_inr: cost,
    latency_ms: latencyMs
  });
  if (error) log.error("usage_insert_failed", { err: error.message });
}

/** Convenience: single-shot text completion (no tools). */
export async function complete(opts: Omit<CallOptions, "tools">, ctx: CallContext): Promise<string> {
  const msg = await callModel(opts, ctx);
  return msg.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
}

/** Extract the first JSON object from model text (models sometimes wrap JSON in prose/fences). */
export function extractJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in model output");
  return JSON.parse(candidate.slice(start, end + 1)) as T;
}
