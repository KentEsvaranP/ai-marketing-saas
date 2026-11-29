# MarketPilot AI

A multi-tenant SaaS where **12 specialist AI agents** run a company's marketing: strategy, market research, competitor analysis, SEO, content, social, paid ads, email, lead generation, analytics, automation, and compliance. Built on **Next.js 15 + TypeScript + Supabase + the Claude API**, fully responsive, and structured around the 13 production layers (see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)).

## What users get
* **Agents page:** run any of the 12 agents with a guided brief; answers stream in live with a tool-activity timeline.
* **Campaigns:** type one goal; the orchestrator plans the steps (e.g. Research → Competitor → Strategy → SEO → Content → Social), runs them in order through a queue, and passes each step's work to the next.
* **Approvals:** sending email, scheduling posts, pushing WordPress drafts, triggering n8n workflows and changing ad budgets are **never automatic**. Owners/admins approve each action.
* **Compliance & Quality** review on every content, social and email output (rules engine + LLM judge), with scores in the Content library.
* **Content, Leads, Run history, Plan & usage** (tokens and ₹ cost by agent), **Settings** (brand profile, brand knowledge for RAG, integrations).
* Plans: Free / Pro ₹2,499 / Agency ₹9,999 per month via Razorpay subscriptions (edit in `src/lib/plans.ts`).

## Quick start (local)
```bash
npm install
cp .env.example .env.local            # fill in at least Supabase + ANTHROPIC_API_KEY + INTEGRATIONS_ENCRYPTION_KEY
npx supabase start                    # local Postgres/Auth (Docker); or use a dev Supabase project
npx supabase db push                  # applies supabase/migrations
npm run dev                           # http://localhost:3000
npm test                              # unit tests (compliance rules, SSRF guard, crypto, cache keys, plans)
```
Generate the encryption key with `openssl rand -base64 32`. Without Upstash/QStash in development, rate limiting is skipped (with a warning) and background jobs call the worker directly; **production requires both**.

## Production checklist
1. **Supabase** production project in `ap-south-1` (Mumbai): run migrations, enable PITR, enable Google provider in Auth, then run `supabase/tests/rls_check.sql` and confirm zero unprotected tables.
2. **Vercel** project (region `bom1`, see `vercel.json`); set env vars separately for Preview and Production, with a separate Supabase project for Preview.
3. **Upstash** Redis + QStash; set the QStash signing keys.
4. **Anthropic Console:** set a monthly spend limit and alerts; copy current prices into `PRICE_INR_PER_MTOK_*` for cost tracking.
5. **Razorpay:** create Pro and Agency plans, set the webhook to `/api/webhooks/razorpay` with events `subscription.*`.
6. **Google Cloud:** OAuth client (redirect `/api/integrations/google/callback`), enable Search Console API, Analytics Data API and Google Ads API; apply for a Google Ads developer token.
7. **Sentry** DSNs, **UptimeRobot/Better Stack** on `/api/health`, alerts on error rate, latency and daily AI spend.
8. GitHub: protect `main`, add `ANTHROPIC_API_KEY_CI`, `DATABASE_DIRECT_URL` and the R2 secrets for the backup workflow.
9. Legal: replace the privacy/terms templates (DPDP Act 2023), add a grievance officer.

## n8n workflows the platform calls
Configure your n8n webhook base URL and signing secret in Settings. Workflows are called at `<base>/<workflow>` with header `X-MarketPilot-Signature` (HMAC-SHA256 of the raw body). Verify it in n8n before acting.
* `social-publish`: `{ platform, publishAt, text, contentId }` → post via your LinkedIn/Meta/X nodes.
* any other name you add to the allow-list (e.g. `lead-nurture`, `crm-sync`, `weekly-report`).

## Project map
```
src/agents/            catalog (public), definitions (prompts, server-only), runner, orchestrator,
                       reviewer, approvals, compliance rules, tools/ (one file per integration)
src/app/api/           agents/[agent]/run (SSE), campaigns, runs, approvals, integrations (+Google OAuth),
                       brand, knowledge, usage, billing, webhooks/razorpay, worker/run, unsubscribe, health
src/app/dashboard/     overview, agents, campaigns, approvals, content, leads, runs, settings, billing
src/lib/               auth, plans, ratelimit, quota, cache, llm, logger, crypto, ssrf, queue, integrations
supabase/migrations/   schema + RLS     docs/  architecture, runbook     evals/  promptfoo     tests/  vitest
```

## Known limits / next steps
* File upload for brand documents (PDF/DOCX → Storage → text extraction) is not implemented yet; pasting text works.
* Social publishing goes through your n8n workflow rather than direct platform APIs (keeps platform app review off your critical path).
* Team invitations UI and multi-workspace creation for agencies are not built yet (the schema supports them).
* Add Playwright end-to-end tests and k6 load tests before launch.
