import { describe, expect, it } from "vitest";
import { runComplianceRules } from "@/agents/compliance/rules";

describe("Compliance & Quality rules engine", () => {
  it("passes clean, sourced copy", () => {
    const r = runComplianceRules({ text: "Our clinic app helps you book patients faster. 62% of clinics still use paper (source: IBEF 2025)." });
    expect(r.verdict).toBe("pass");
  });

  it("flags absolute claims", () => {
    const r = runComplianceRules({ text: "Guaranteed results and the best in India!" });
    expect(r.findings.map((f) => f.rule)).toContain("absolute_claim");
    expect(r.verdict).not.toBe("pass");
  });

  it("blocks income claims", () => {
    const r = runComplianceRules({ text: "Join now and earn ₹50,000 per month from home." });
    expect(r.verdict).toBe("block");
  });

  it("blocks personal data in copy", () => {
    expect(runComplianceRules({ text: "Call Ravi on 9876543210 today" }).verdict).toBe("block");
    expect(runComplianceRules({ text: "PAN ABCDE1234F on file" }).verdict).toBe("block");
  });

  it("requires unsubscribe in emails", () => {
    expect(runComplianceRules({ text: "Hi {{first_name}}, big sale!", kind: "email" }).verdict).toBe("block");
    expect(runComplianceRules({ text: "Hi {{first_name}}, new features. Unsubscribe here.", kind: "email" }).verdict).toBe("pass");
  });

  it("enforces brand banned phrases and disclaimers", () => {
    const r = runComplianceRules({
      text: "The cheapest software ever.",
      brand: { bannedPhrases: ["cheapest"], requiredDisclaimers: ["T&C apply"] }
    });
    expect(r.findings.map((f) => f.rule)).toEqual(expect.arrayContaining(["brand_banned_phrase", "missing_disclaimer"]));
  });

  it("checks X length and hashtag spam", () => {
    const r = runComplianceRules({ text: "a".repeat(300), kind: "social_post", channel: "x" });
    expect(r.findings.some((f) => f.rule === "length_limit")).toBe(true);
  });

  it("flags unsourced statistics", () => {
    const r = runComplianceRules({ text: "Over 90% of marketers love us." });
    expect(r.findings.some((f) => f.rule === "unsourced_statistic")).toBe(true);
  });
});
