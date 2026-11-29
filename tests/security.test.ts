import { describe, expect, it } from "vitest";
import { randomBytes, createHmac } from "node:crypto";
import { isPrivateIp, isSafePublicUrl } from "@/lib/ssrf";
import { decryptJson, encryptJson, verifyHmacSha256 } from "@/lib/crypto";
import { cacheKey } from "@/lib/cacheKey";
import { redact } from "@/lib/logger";
import { PLANS, planAllowsAgent } from "@/lib/plans";

describe("SSRF guard", () => {
  it.each([
    "http://localhost/admin", "http://127.0.0.1", "http://10.0.0.5", "http://192.168.1.1",
    "http://169.254.169.254/latest/meta-data", "http://[::1]/", "file:///etc/passwd",
    "http://metadata.google.internal", "http://user:pw@example.com", "http://example.com:8080", "http://2130706433"
  ])("blocks %s", (u) => expect(isSafePublicUrl(u).ok).toBe(false));

  it.each(["https://www.example.com/pricing", "http://competitor.in"])("allows %s", (u) => expect(isSafePublicUrl(u).ok).toBe(true));

  it("detects private resolved IPs", () => {
    expect(isPrivateIp("10.1.2.3")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });
});

describe("Secrets", () => {
  const key = randomBytes(32).toString("base64");
  it("round-trips AES-GCM", () => {
    const c = encryptJson({ apiKey: "sk-test" }, key);
    expect(c).not.toContain("sk-test");
    expect(decryptJson<{ apiKey: string }>(c, key).apiKey).toBe("sk-test");
  });
  it("rejects tampered ciphertext", () => {
    const c = encryptJson({ a: 1 }, key).split(".");
    c[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptJson(c.join("."), key)).toThrow();
  });
  it("verifies Razorpay-style HMAC signatures", () => {
    const body = '{"event":"subscription.charged"}';
    const sig = createHmac("sha256", "whsec").update(body).digest("hex");
    expect(verifyHmacSha256(body, sig, "whsec")).toBe(true);
    expect(verifyHmacSha256(body + " ", sig, "whsec")).toBe(false);
    expect(verifyHmacSha256(body, null, "whsec")).toBe(false);
  });
});

describe("Cache keys", () => {
  it("normalises whitespace and case", () => {
    expect(cacheKey("faq", "v1", null, "What is  your RETURN policy?")).toBe(cacheKey("faq", "v1", null, "what is your return policy?"));
  });
  it("changes with version and scope", () => {
    const a = cacheKey("faq", "v1", "org1", "q");
    expect(cacheKey("faq", "v2", "org1", "q")).not.toBe(a);
    expect(cacheKey("faq", "v1", "org2", "q")).not.toBe(a);
  });
});

describe("Log redaction", () => {
  it("removes secrets", () => {
    const out = JSON.stringify(redact({ apiKey: "abc", note: "key sk-ant-1234567890abcdef", nested: { password: "x" } }));
    expect(out).not.toContain("abc");
    expect(out).not.toContain("sk-ant-1234567890abcdef");
    expect(out).not.toContain('"x"');
  });
});

describe("Plans", () => {
  it("free plan only gets core agents", () => {
    expect(planAllowsAgent("free", "content")).toBe(true);
    expect(planAllowsAgent("free", "ads")).toBe(false);
    expect(planAllowsAgent("pro", "ads")).toBe(true);
  });
  it("quotas increase with plan", () => {
    expect(PLANS.pro.dailyTokens).toBeGreaterThan(PLANS.free.dailyTokens);
    expect(PLANS.agency.requestsPerMinute).toBeGreaterThan(PLANS.pro.requestsPerMinute);
  });
});
