# Incident & recovery runbook (Layer 13)

## Targets
| Metric | Target |
|---|---|
| Monthly uptime (web app + API) | 99.9% (about 43 min downtime/month) |
| RPO (max data loss) | 1 hour (Supabase point-in-time recovery) |
| RTO (max downtime) | 1 hour |
| AI features during a provider outage | Degraded, not down (fallback model + clear message) |

## Backups
1. Supabase Pro: daily backups + PITR enabled on the production project.
2. Nightly `pg_dump` to Cloudflare R2 (`.github/workflows/backup.yml`), a separate provider account with its own MFA.
3. Restore drill every quarter: restore the latest R2 dump into a scratch Supabase project, run `supabase/tests/rls_check.sql`, open the app against it, and record how long it took.

## Who does what
* **Incident lead:** whoever is on call (rota in the team calendar). MFA on every admin account.
* **Comms:** post on the status page within 15 minutes, update every 30 minutes.

## Playbooks
**Bad deploy:** Vercel → Deployments → previous green build → *Promote to production*. Then revert the commit on `main` and investigate.

**AI provider outage or 429s:** the app retries with backoff and switches to `MODEL_FALLBACK` automatically. If both fail, users see "The agent could not finish". Post a status update; consider raising `MODEL_FALLBACK` to another provider via an LLM gateway.

**Runaway cost / abuse:** check Run history and `usage_events` by org; lower that org's plan or block the IP in Cloudflare; the provider console spend cap is the last line.

**Accidental data deletion:** Supabase → Database → Backups → PITR to one minute before the event, into a NEW project first; verify; then swap or copy the affected rows back.

**Leaked key:** rotate immediately (provider console + host env vars), redeploy, review provider usage logs for the exposure window. For `INTEGRATIONS_ENCRYPTION_KEY`: decrypt with old key and re-encrypt with the new one before removing the old key.

**Webhook failures (Razorpay):** Razorpay retries automatically; idempotency table prevents double processing. Re-send from the Razorpay dashboard if needed.
