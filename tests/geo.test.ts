import { describe, expect, it } from "vitest";
import { aggregate, analyzeMentions, extractDomains, firstIndex } from "@/agents/geo/analyze";

const brand = { name: "Nila Clinics", domain: "nilaclinics.in" };
const competitors = [{ name: "Practo" }, { name: "Apollo 24|7", aliases: ["Apollo 247"] }];

describe("GEO mention analysis", () => {
  it("finds brand and competitor order", () => {
    const r = analyzeMentions("Top picks: Practo, then Nila Clinics. Apollo 247 is also popular.", brand, competitors);
    expect(r.ranking).toEqual(["Practo", "Nila Clinics", "Apollo 24|7"]);
    expect(r.brandMentioned).toBe(true);
    expect(r.brandRank).toBe(2);
  });

  it("matches the brand domain and ignores partial words", () => {
    expect(firstIndex("See nilaclinics.in for details", brand)).toBeGreaterThanOrEqual(0);
    expect(firstIndex("Practorial content", { name: "Practo" })).toBe(-1);
  });

  it("reports when the brand is missing", () => {
    const r = analyzeMentions("Use Practo for bookings.", brand, competitors);
    expect(r.brandMentioned).toBe(false);
    expect(r.brandRank).toBeNull();
    expect(r.competitorsMentioned).toEqual(["Practo"]);
  });

  it("extracts cited domains", () => {
    expect(extractDomains("Sources: https://www.practo.com/x and https://example.org/a?b=1")).toEqual(["practo.com", "example.org"]);
  });

  it("aggregates visibility and share of voice", () => {
    const rs = [
      analyzeMentions("Nila Clinics and Practo", brand, competitors),
      analyzeMentions("Practo only", brand, competitors),
      analyzeMentions("Nila Clinics is great", brand, competitors),
      analyzeMentions("Apollo 247", brand, competitors)
    ];
    const a = aggregate(rs, "Nila Clinics", ["Practo", "Apollo 24|7"]);
    expect(a.visibilityPct).toBe(50);
    expect(a.shareOfVoicePct).toBe(40); // 2 brand mentions of 5 total
    expect(a.avgRank).toBe(1);
  });
});
