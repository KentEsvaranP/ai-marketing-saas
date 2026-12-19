import "server-only";

/**
 * Server-only environment access (Layers 1, 5, 8).
 * Importing this file from a client component fails the build ("server-only"),
 * so secrets can never be bundled into browser JavaScript.
 */
function read(name: string, required = true): string {
  const v = process.env[name];
  if (!v && required) throw new Error(`Missing required environment variable: ${name}`);
  return v ?? "";
}

export const env = {
  isProd: process.env.NODE_ENV === "production",
  appUrl: () => read("NEXT_PUBLIC_APP_URL"),
  supabaseUrl: () => read("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => read("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),

  anthropicKey: () => read("ANTHROPIC_API_KEY"),
  anthropicBaseUrl: () => read("ANTHROPIC_BASE_URL", false) || undefined,
  heliconeKey: () => read("HELICONE_API_KEY", false) || undefined,
  modelPrimary: () => read("MODEL_PRIMARY", false) || "claude-sonnet-5-5",
  modelFast: () => read("MODEL_FAST", false) || "claude-haiku-5-5",
  modelFallback: () => read("MODEL_FALLBACK", false) || "claude-haiku-5-5",
  priceInPerMTok: () => Number(read("PRICE_INR_PER_MTOK_INPUT", false) || 0),
  priceOutPerMTok: () => Number(read("PRICE_INR_PER_MTOK_OUTPUT", false) || 0),

  redisUrl: () => read("UPSTASH_REDIS_REST_URL", false),
  redisToken: () => read("UPSTASH_REDIS_REST_TOKEN", false),
  qstashToken: () => read("QSTASH_TOKEN", false),
  qstashCurrentKey: () => read("QSTASH_CURRENT_SIGNING_KEY", false),
  qstashNextKey: () => read("QSTASH_NEXT_SIGNING_KEY", false),

  encryptionKey: () => read("INTEGRATIONS_ENCRYPTION_KEY"),

  razorpayKeyId: () => read("RAZORPAY_KEY_ID", false),
  razorpayKeySecret: () => read("RAZORPAY_KEY_SECRET", false),
  razorpayWebhookSecret: () => read("RAZORPAY_WEBHOOK_SECRET"),
  razorpayPlanPro: () => read("RAZORPAY_PLAN_ID_PRO", false),
  razorpayPlanAgency: () => read("RAZORPAY_PLAN_ID_AGENCY", false),

  tavilyKey: () => read("TAVILY_API_KEY", false),
  resendKey: () => read("RESEND_API_KEY", false),
  emailFrom: () => read("EMAIL_FROM", false) || "MarketPilot <noreply@example.com>",
  voyageKey: () => read("VOYAGE_API_KEY", false),

  googleClientId: () => read("GOOGLE_CLIENT_ID", false),
  googleClientSecret: () => read("GOOGLE_CLIENT_SECRET", false),
  googleAdsDevToken: () => read("GOOGLE_ADS_DEVELOPER_TOKEN", false),
  googleAdsVersion: () => read("GOOGLE_ADS_API_VERSION", false) || "v21",
  metaGraphVersion: () => read("META_GRAPH_API_VERSION", false) || "v23.0",

  // GEO agent: optional extra AI engines to test brand visibility in
  openaiKey: () => read("OPENAI_API_KEY", false),
  openaiGeoModel: () => read("OPENAI_GEO_MODEL", false) || "gpt-4o-mini",
  geminiKey: () => read("GEMINI_API_KEY", false),
  geminiGeoModel: () => read("GEMINI_GEO_MODEL", false) || "gemini-2.5-flash",
  perplexityKey: () => read("PERPLEXITY_API_KEY", false),
  perplexityGeoModel: () => read("PERPLEXITY_GEO_MODEL", false) || "sonar"
};
