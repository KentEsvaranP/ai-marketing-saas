import "server-only";
import type { ToolDef } from "@/agents/types";
import { adminClient } from "@/lib/supabase/admin";
import { apiKeyFor } from "@/lib/integrations";
import { fetchJson, str } from "./util";

export async function embed(orgId: string, input: string[], inputType: "query" | "document"): Promise<number[][] | null> {
  const key = await apiKeyFor(orgId, "voyage");
  if (!key) return null;
  const j = await fetchJson<{ data: { embedding: number[] }[] }>("https://api.voyageai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ input, model: "voyage-3", input_type: inputType })
  });
  return j.data.map((d) => d.embedding);
}

/** RAG over the workspace's brand docs. ALWAYS filtered by org_id (Layer 8). */
export const searchBrandKnowledge: ToolDef<{ query: string }> = {
  name: "search_brand_knowledge",
  description: "Search this workspace's uploaded brand documents (product sheets, past campaigns, guidelines) and brand profile. Use before writing anything brand-specific.",
  input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  risk: "read",
  async run(args, ctx) {
    const db = adminClient();
    const { data: brand } = await db.from("brand_profiles").select("*").eq("org_id", ctx.orgId).maybeSingle();
    const vectors = await embed(ctx.orgId, [str(args.query, 500)], "query");
    if (!vectors) return { ok: true, brandProfile: brand ?? null, chunks: [], note: "Document search not configured; using brand profile only." };
    const { data, error } = await db.rpc("match_doc_chunks", {
      p_org: ctx.orgId,
      p_query: JSON.stringify(vectors[0]),
      p_limit: 6
    });
    if (error) throw error;
    return {
      ok: true,
      brandProfile: brand ?? null,
      chunks: (data ?? []).map((c: { content: string; similarity: number }) => ({ content: c.content, similarity: Number(c.similarity.toFixed(3)) }))
    };
  }
};
