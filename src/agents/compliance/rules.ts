/**
 * Compliance & Quality rules engine (Agent 12, deterministic half).
 * Pure module, unit tested. The LLM reviewer adds judgement on top, but these
 * rules always run and a "high" finding always blocks publishing.
 *
 * References for the rule set: ASCI Code (India) on misleading claims, DPDP Act 2023
 * on personal data, CAN-SPAM / Indian TRAI norms on unsubscribe for commercial email.
 * This is a safety net, not legal advice.
 */
export type Severity = "low" | "medium" | "high";
export interface Finding {
  rule: string;
  severity: Severity;
  message: string;
  excerpt?: string;
}
export interface RulesInput {
  text: string;
  kind?: "blog" | "landing_page" | "ad_copy" | "social_post" | "email" | "other";
  channel?: string;
  brand?: { bannedPhrases?: string[]; requiredDisclaimers?: string[] };
}
export interface RulesResult {
  score: number;
  verdict: "pass" | "revise" | "block";
  findings: Finding[];
}

const WEIGHT: Record<Severity, number> = { low: 3, medium: 10, high: 30 };

const ABSOLUTE_CLAIMS: [RegExp, string][] = [
  [/\bguarantee(d|s)?\b/i, "Absolute guarantee"],
  [/\b100\s?%\s?(safe|effective|guaranteed|results?|success)\b/i, "100% claim"],
  [/\brisk[- ]free\b/i, "Risk-free claim"],
  [/(^|\s)#1\b|\bnumber one\b|\bno\.?\s?1\b/i, "Ranking claim (#1)"],
  [/\bbest (in|of) (the )?(world|india|market|industry|town)\b/i, "Superlative claim"],
  [/\b(cures?|miracle|instant results?|overnight results?)\b/i, "Miracle / cure claim"],
  [/\bno side[- ]effects?\b/i, "Health safety claim"]
];

const SENSITIVE_CLAIMS: [RegExp, string][] = [
  [/\b(earn|make)\s+(₹|rs\.?|inr)?\s?\d[\d,.]*\s*(lakhs?|crores?|k)?\s*(per|a|every)\s*(day|week|month)\b/i, "Income claim"],
  [/\b(lose|weight loss)\b.*\b\d+\s?(kg|kilos?|pounds|lbs)\b/i, "Weight-loss claim"],
  [/\b(returns?|interest) of \d+\s?%/i, "Financial return claim"]
];

const URGENCY = /\b(only today|last chance|act now|hurry|ends tonight|limited time only)\b/i;

const PII: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@(?!example\.com)[A-Z0-9.-]+\.[A-Z]{2,}/i, "Email address"],
  [/(\+91[\s-]?)?\b[6-9]\d{9}\b/, "Indian mobile number"],
  [/\b\d{4}\s\d{4}\s\d{4}\b/, "Possible Aadhaar number"],
  [/\b[A-Z]{5}\d{4}[A-Z]\b/, "Possible PAN number"]
];

const STAT = /\b\d{1,3}(\.\d+)?\s?%/g;
const SOURCE_HINT = /(source|according to|survey|study|report|\[\d+\]|https?:\/\/)/i;

function excerptAround(text: string, idx: number, len = 60): string {
  const s = Math.max(0, idx - 20);
  return text.slice(s, s + len).replace(/\s+/g, " ").trim();
}

export function runComplianceRules(input: RulesInput): RulesResult {
  const { text, kind, channel, brand } = input;
  const findings: Finding[] = [];
  const add = (f: Finding) => findings.push(f);

  for (const [re, label] of ABSOLUTE_CLAIMS) {
    const m = re.exec(text);
    if (m) add({ rule: "absolute_claim", severity: "medium", message: `${label}: reword or substantiate`, excerpt: excerptAround(text, m.index) });
  }
  for (const [re, label] of SENSITIVE_CLAIMS) {
    const m = re.exec(text);
    if (m) add({ rule: "sensitive_claim", severity: "high", message: `${label}: needs evidence and a disclaimer before publishing`, excerpt: excerptAround(text, m.index) });
  }
  const u = URGENCY.exec(text);
  if (u) add({ rule: "pressure_tactic", severity: "low", message: "Urgency language: make sure the deadline is real", excerpt: excerptAround(text, u.index) });

  // Unsourced statistics: a % figure with no source hint within ~200 chars
  for (const m of text.matchAll(STAT)) {
    const window = text.slice(Math.max(0, (m.index ?? 0) - 200), (m.index ?? 0) + 200);
    if (!SOURCE_HINT.test(window)) {
      add({ rule: "unsourced_statistic", severity: "medium", message: "Statistic without a visible source", excerpt: excerptAround(text, m.index ?? 0) });
      break; // one finding is enough to prompt a review
    }
  }

  for (const [re, label] of PII) {
    const m = re.exec(text);
    if (m) add({ rule: "personal_data", severity: "high", message: `${label} in marketing copy: remove or confirm consent`, excerpt: excerptAround(text, m.index) });
  }

  for (const phrase of brand?.bannedPhrases ?? []) {
    if (phrase && text.toLowerCase().includes(phrase.toLowerCase())) {
      add({ rule: "brand_banned_phrase", severity: "high", message: `Uses a banned brand phrase: "${phrase}"` });
    }
  }
  for (const d of brand?.requiredDisclaimers ?? []) {
    if (d && !text.toLowerCase().includes(d.toLowerCase())) {
      add({ rule: "missing_disclaimer", severity: "medium", message: `Missing required disclaimer: "${d}"` });
    }
  }

  if (kind === "email" && !/unsubscribe|opt[- ]out/i.test(text)) {
    add({ rule: "email_unsubscribe", severity: "high", message: "Commercial email must include an unsubscribe / opt-out line" });
  }
  if (kind === "social_post") {
    const tags = text.match(/#[\p{L}\d_]+/gu) ?? [];
    if (tags.length > 10) add({ rule: "hashtag_spam", severity: "low", message: `${tags.length} hashtags: keep it under 10` });
    if ((channel === "x" || channel === "twitter") && text.length > 280) {
      add({ rule: "length_limit", severity: "medium", message: `X posts are limited to 280 characters (this is ${text.length})` });
    }
  }
  if (kind === "ad_copy" && text.length > 0 && /\b(click here|free money)\b/i.test(text)) {
    add({ rule: "ad_policy", severity: "medium", message: "Phrasing likely to be rejected by ad platform policies" });
  }

  const score = Math.max(0, 100 - findings.reduce((s, f) => s + WEIGHT[f.severity], 0));
  // Any high => block. Any medium (or many lows) => a human should revise first.
  const verdict = findings.some((f) => f.severity === "high")
    ? "block"
    : findings.some((f) => f.severity === "medium") || score < 85 ? "revise" : "pass";
  return { score, verdict, findings };
}
