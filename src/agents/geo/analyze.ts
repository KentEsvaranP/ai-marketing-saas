/**
 * GEO (AI search visibility) analysis. Pure module, no imports, unit tested.
 * Given one AI assistant answer, find which brands it mentions, in what order,
 * and which websites it cites. Aggregates many answers into scores.
 */
export interface Entity { name: string; domain?: string | null; aliases?: string[] }

export interface MentionResult {
  brandMentioned: boolean;
  brandRank: number | null;          // 1 = first brand named in the answer
  competitorsMentioned: string[];
  ranking: string[];                 // all tracked entities in order of first mention
  citedDomains: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cleanDomain = (d: string) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

/** First index where any of the entity's names/domain appears (word-boundary, case-insensitive), or -1. */
export function firstIndex(text: string, e: Entity): number {
  const terms = [e.name, ...(e.aliases ?? []), ...(e.domain ? [cleanDomain(e.domain)] : [])]
    .map((t) => t?.trim())
    .filter((t): t is string => !!t && t.length >= 2);
  let best = -1;
  for (const t of terms) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escape(t)}(?=$|[^\\p{L}\\p{N}])`, "iu");
    const m = re.exec(text);
    if (m) {
      const idx = m.index + m[1].length;
      if (best === -1 || idx < best) best = idx;
    }
  }
  return best;
}

export function extractDomains(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/https?:\/\/[^\s)\]>"']+/gi)) {
    try {
      out.add(new URL(m[0]).hostname.replace(/^www\./, "").toLowerCase());
    } catch { /* ignore malformed */ }
  }
  return [...out];
}

export function analyzeMentions(answer: string, brand: Entity, competitors: Entity[], citations: string[] = []): MentionResult {
  const all = [{ e: brand, isBrand: true }, ...competitors.map((e) => ({ e, isBrand: false }))]
    .map((x) => ({ ...x, idx: firstIndex(answer, x.e) }))
    .filter((x) => x.idx >= 0)
    .sort((a, b) => a.idx - b.idx);
  const ranking = all.map((x) => x.e.name);
  const brandPos = all.findIndex((x) => x.isBrand);
  const citedDomains = [...new Set([...extractDomains(answer), ...citations.map(cleanDomain)])].filter(Boolean);
  return {
    brandMentioned: brandPos >= 0,
    brandRank: brandPos >= 0 ? brandPos + 1 : null,
    competitorsMentioned: all.filter((x) => !x.isBrand).map((x) => x.e.name),
    ranking,
    citedDomains
  };
}

export interface Aggregate {
  answers: number;
  visibilityPct: number;            // % of answers that mention the brand
  avgRank: number | null;           // average position when mentioned
  shareOfVoicePct: number;          // brand mentions / all tracked-entity mentions
  byEntity: { name: string; mentions: number; pct: number }[];
  topCitedDomains: { domain: string; count: number }[];
}

export function aggregate(results: MentionResult[], brandName: string, competitorNames: string[]): Aggregate {
  const n = results.length || 1;
  const counts = new Map<string, number>([[brandName, 0], ...competitorNames.map((c) => [c, 0] as [string, number])]);
  const domains = new Map<string, number>();
  const ranks: number[] = [];
  for (const r of results) {
    if (r.brandMentioned) {
      counts.set(brandName, (counts.get(brandName) ?? 0) + 1);
      if (r.brandRank) ranks.push(r.brandRank);
    }
    for (const c of r.competitorsMentioned) counts.set(c, (counts.get(c) ?? 0) + 1);
    for (const d of r.citedDomains) domains.set(d, (domains.get(d) ?? 0) + 1);
  }
  const totalMentions = [...counts.values()].reduce((a, b) => a + b, 0);
  const brandMentions = counts.get(brandName) ?? 0;
  return {
    answers: results.length,
    visibilityPct: Math.round((brandMentions / n) * 100),
    avgRank: ranks.length ? +(ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(1) : null,
    shareOfVoicePct: totalMentions ? Math.round((brandMentions / totalMentions) * 100) : 0,
    byEntity: [...counts.entries()]
      .map(([name, mentions]) => ({ name, mentions, pct: Math.round((mentions / n) * 100) }))
      .sort((a, b) => b.mentions - a.mentions),
    topCitedDomains: [...domains.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
  };
}
