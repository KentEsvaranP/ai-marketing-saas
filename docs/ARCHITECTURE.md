# MarketPilot AI: architecture, layer by layer

This document maps every part of the codebase to the 13 layers in your guides. Each section says **what we built**, **where it lives** and **which "Common mistakes" row it avoids**.

```
Browser (Next.js, responsive)          ──►  Our API routes (Next.js, Node runtime, Mumbai region)
  • never sees provider keys                 • auth → rate limit → plan → quota → validate
  • streams via SSE / Realtime               • agent runner (tool-use loop, allow-lists)
                                             • approvals (human-in-the-loop)
                                                      │
        ┌──────────────────────┬───────────────┬──────┴──────────┬──────────────────────┐
   Supabase Postgres      Upstash Redis     Upstash QStash     Claude API          Customer tools
   RLS, pgvector,         rate limits,      background         primary + fallback  GSC, GA4, Ads, Meta,
   usage ledger           caches            agent jobs         model, caching      HubSpot, Resend, n8n…
```

## The 13 agents

| # | Agent | Tools it may call (allow-list) | Risky actions (need approval) |
|---|---|---|---|
| 1 | Marketing Strategy | brand knowledge, web search, page fetch, GA4, HubSpot | – |
| 2 | Market Research | web search, page fetch, brand knowledge | – |
| 3 | Competitor Analysis | web search, page fetch (SSRF-guarded), brand knowledge | – |
| 4 | SEO | Search Console, web search, page fetch, brand knowledge | – |
| 5 | Content Marketing | brand knowledge, web search, page fetch, save/list content | WordPress draft |
| 6 | Social Media | brand knowledge, save/list content | schedule post (via n8n) |
| 7 | Paid Advertising | Google Ads GAQL, Meta insights | budget change |
| 8 | Email Marketing | HubSpot, brand knowledge, save/list content | send campaign (Resend) |
| 9 | Lead Generation | web search, page fetch, Apollo company enrich, HubSpot, save lead | – |
| 10 | Analytics | GA4, Search Console, Google Ads, Meta | – |
| 11 | Marketing Automation | list/schedule content | trigger n8n workflow, schedule post |
| 12 | Compliance & Quality | rules engine, brand knowledge | – (also auto-reviews agents 5, 6, 8) |
| 13 | AI Search Visibility (GEO) | AI visibility check (Claude + optional ChatGPT/Gemini/Perplexity), web search, page fetch, brand knowledge, save content | – (results stored in `geo_checks` for trends) |

* Public card (names, form fields): `src/agents/catalog.ts`. Private prompt + allow-list + limits: `src/agents/definitions.ts` (server-only).
* Shared guardrails (prompt injection, no invented facts, privacy, ASCI, approvals): `src/agents/prompts/guardrails.ts`.
* Tool-use loop: `src/agents/runner.ts`. Orchestrator for multi-agent campaigns: `src/agents/orchestrator.ts`.

---

## Layer 1: Frontend foundations
* Next.js App Router + Tailwind v4. Mobile-first: drawer navigation below `lg`, 44px touch targets, 16px inputs (no iOS zoom), tables scroll sideways, safe-area padding. `src/components/Shell.tsx`, `src/app/globals.css`.
* Browser calls **only our backend** (`src/lib/api.ts`); no provider key or `NEXT_PUBLIC_` secret exists.
* Streaming UI: Server-Sent Events from `/api/agents/:agent/run`, parsed in `streamAgent()`; loading, stop and error states in `AgentWorkspace.tsx`.
* AI output rendered with `react-markdown` (`skipHtml`, safe URL transform, no images). ESLint forbids `dangerouslySetInnerHTML`.
* Landing page is server-rendered and revalidated hourly (SEO + fast first load).

## Layer 2: APIs & backend logic
* REST endpoints under `src/app/api/**`. `route()` wrapper returns correct status codes (400/401/403/404/409/429/502/503) and a generic message on 500, with request id (`src/lib/http.ts`).
* Every input validated with zod (agent forms build their schema from field definitions with max lengths) **before** spending tokens. `max_tokens` on every model call.
* System prompts and tools live on the server only.
* Webhooks: Razorpay signature + event-id idempotency + subscription-id match (`api/webhooks/razorpay`). QStash signature on the worker. n8n calls are HMAC-signed by us.

## Layer 3: Database & storage
* Schema in `supabase/migrations/*.sql`, versioned in Git: tenancy (orgs, members), brand, documents + `doc_chunks` (pgvector 1024, HNSW index), campaigns, runs, run_events, approvals, usage_events, content_items, leads, integrations, webhook_events, email_suppressions.
* Indexes on every filter column (`org_id, created_at`, `run_id`, `campaign_id`).
* Token usage per call in `usage_events` → quotas, cost dashboards, per-agent billing insight.
* Files: store in Supabase Storage, DB keeps `storage_path` only (pasted-text ingestion is implemented; file upload is the next step).

## Layer 4: Auth & permissions
* Supabase Auth (magic link + Google). Middleware refreshes sessions and gates `/dashboard` (UX only).
* `requireContext()` (`src/lib/auth.ts`) on every API call: user from the **verified** token, org membership and **plan from the database**. A request body can never change the plan.
* Roles: owner (billing), admin (integrations, brand, approvals), member (run agents). Least-privilege OAuth scopes (read-only GSC/GA4).

## Layer 5: Hosting & deployment
* Vercel (region `bom1`, Mumbai) with function durations in `vercel.json`; `Dockerfile` for Railway/Render/Cloud Run.
* Three environments: development (local Supabase + test keys), preview (separate Supabase project and keys, one per PR), production. `.env.example` documents each variable; `.env*` is git-ignored.
* Long AI work goes to the queue, never into a 10-second function.

## Layer 6: Cloud & compute
* No GPUs: the provider runs the model. Short requests on serverless; long agent runs and campaigns on the QStash worker (`/api/worker/run`, idempotent claim `queued → running`).
* Each campaign step is a separate job, so no single request needs to outlive platform limits.

## Layer 7: CI/CD & version control
* `.github/workflows/ci.yml`: gitleaks secret scan → lint → typecheck → unit tests → build → promptfoo evals (only when prompts change).
* Prompts are code with versions (`GUARDRAILS_VERSION`, `promptVersion`) stored on every run.
* Protect `main`: require PR + passing `check` job.

## Layer 8: Security & RLS
* RLS on **every** table; membership-based policies via `is_org_member()`; column grants hide `integrations.secret_ciphertext` and stop users editing `organizations.plan`. Audit script: `supabase/tests/rls_check.sql`.
* Service-role key only in server code (`src/lib/supabase/admin.ts`, `server-only`), always with an explicit `org_id` filter.
* Integration secrets AES-256-GCM encrypted (`src/lib/crypto.ts`).
* Prompt injection defence: tool output wrapped as `<untrusted_tool_output>`, guardrail rule #1, per-agent tool allow-lists, and **all external actions require human approval** (atomic claim, owner/admin only, re-checked compliance at execution).
* SSRF guard + DNS-rebinding check for page fetching; RAG search always tenant-filtered; security headers/CSP in `next.config.mjs`.

## Layer 9: Rate limiting
* Upstash sliding windows per user (plan-based) and per IP; fails closed in production. 429 + `Retry-After`.
* Daily token quota per org from the usage ledger; per-run token budget; daily campaign cap.
* Provider 429/529: exponential backoff with jitter, then fallback model. **Set a monthly spend cap in the Anthropic Console** as the final safety net.

| Plan | Runs/min/user | Tokens/day/org | Tokens/run | Campaigns/day |
|---|---|---|---|---|
| Free | 5 | 60k | 20k | 1 |
| Pro (₹2,499) | 20 | 1.5M | 150k | 20 |
| Agency (₹9,999) | 60 | 6M | 300k | 100 |

## Layer 10: Caching & CDN
* Web search cached 6h, fetched pages 12h, Google access tokens 50 min, all with versioned keys (`src/lib/cacheKey.ts`) and TTLs; personalised data is org-scoped.
* Anthropic prompt caching: the long, stable system prompt is sent first with `cache_control`, and dynamic content goes last.
* Static assets: immutable cache headers via Vercel's edge network.

## Layer 11: Load balancing & scaling
* Stateless app: sessions in Supabase Auth, state in Postgres/Redis, files in Storage. `/api/health` for load balancers and uptime checks.
* Use the Supavisor pooled connection string for any direct SQL. Supabase client uses HTTP (PostgREST), so no connection storms.
* Queue smooths spikes; fallback model protects against provider limits. Load test with k6 before launches; request a higher provider rate tier in advance.

## Layer 12: Error tracking & logs
* Sentry on server, edge and browser (request bodies and cookies stripped).
* Structured JSON logs with redaction of keys, tokens, card and Aadhaar-like numbers (`src/lib/logger.ts`).
* Every model call logged with tokens, latency and cost; every run keeps its events (tool calls, approvals) for replay. Optional Helicone gateway (`ANTHROPIC_BASE_URL`) for full LLM traces.
* Alerts to set: error rate > 2% for 5 min, p95 latency > 30 s, daily AI spend > budget.

## Layer 13: Availability & recovery
* See `docs/RUNBOOK.md`: targets (99.9%, RPO 1h, RTO 1h), nightly off-site backup (`.github/workflows/backup.yml`) + Supabase PITR, quarterly restore drill, fallback model, friendly error page, status page.
