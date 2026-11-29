import { z } from "zod";
import { requireContext } from "@/lib/auth";
import { ApiError, clientIp, parseJson, route } from "@/lib/http";
import { enforceRateLimits } from "@/lib/ratelimit";
import { adminClient } from "@/lib/supabase/admin";
import { embed } from "@/agents/tools/knowledge";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({ title: z.string().trim().min(1).max(200), text: z.string().min(50).max(200_000) });

function chunk(text: string, size = 1200, overlap = 150): string[] {
  const clean = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  const out: string[] = [];
  for (let i = 0; i < clean.length; i += size - overlap) out.push(clean.slice(i, i + size));
  return out;
}

/**
 * POST /api/knowledge – add a brand document (pasted text) to the RAG store (Layer 3).
 * Embeddings are stored with org_id; search is always tenant-filtered (Layer 8).
 */
export const POST = route(async (req) => {
  const ctx = await requireContext(req, { roles: ["owner", "admin"] });
  await enforceRateLimits({ userId: ctx.userId, ip: clientIp(req), plan: ctx.plan });
  const { title, text } = await parseJson(req, Body);
  const pieces = chunk(text);
  if (pieces.length > 200) throw new ApiError(413, "Document too long: split it into smaller documents");

  const db = adminClient();
  const { data: doc, error } = await db.from("documents")
    .insert({ org_id: ctx.orgId, title, mime_type: "text/plain", created_by: ctx.userId }).select("id").single();
  if (error) throw error;

  for (let i = 0; i < pieces.length; i += 64) {
    const batch = pieces.slice(i, i + 64);
    const vectors = await embed(ctx.orgId, batch, "document");
    if (!vectors) throw new ApiError(400, "Document search needs a Voyage AI key (Settings → Integrations).");
    const { error: e } = await db.from("doc_chunks").insert(
      batch.map((content, j) => ({ org_id: ctx.orgId, document_id: doc.id, content, embedding: JSON.stringify(vectors[j]) }))
    );
    if (e) throw e;
  }
  return Response.json({ id: doc.id, chunks: pieces.length }, { status: 201 });
});

export const GET = route(async (req) => {
  const ctx = await requireContext(req);
  const { data } = await adminClient().from("documents").select("id, title, created_at")
    .eq("org_id", ctx.orgId).order("created_at", { ascending: false });
  return Response.json({ documents: data ?? [] });
});
