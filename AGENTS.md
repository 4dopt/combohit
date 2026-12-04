# Workspace Operating Rules & Permanent Constraints

All code in this repository MUST strictly adhere to the three domain security and orchestration rules below across all phases:

## 1. White-Label Security Guard (`white-label-security-guard`)
- **Rule 1 (Credential Sanitization):** Upstream APIs (Dokploy/Coolify) return plaintext database and root passwords in project inspection responses. NEVER log raw upstream JSON responses to console, error trackers, or `provisioning_logs`. Extract only required IDs/fields and discard the payload immediately.
- **Rule 2 (Brand Masking):** Never expose upstream vendor names (`Hetzner`, `DigitalOcean`, `Dokploy`, `Coolify`, `MXroute`, `DirectAdmin`, `20i`, `Zoho`) or raw upstream IP addresses in UI copy, error messages, or API responses sent to the browser. Always map errors to clean white-label messages and masked hostnames (`edge.<brand>`, `db.<brand>`, `mail.<brand>`, `webmail.<brand>`).
- **Rule 3 (Encryption at Rest):** Encrypt all database passwords and SMTP credentials using Node `crypto` (`aes-256-gcm`) with a server-side `ENCRYPTION_MASTER_KEY` before inserting into Supabase.

## 2. PaaS Orchestrator (`paas-orchestrator`)
- **Rule 1 (Idempotent Provisioning):** Before calling `createProjectAndApp` or `createIsolatedPostgres`, check `cloud_apps` / `cloud_databases` for an existing record matching the request to prevent duplicate VPS containers on network retries.
- **Rule 2 (Strict Auth Headers):** When targeting Dokploy, authenticate exclusively with the `x-api-key` header (never `Authorization: Bearer`). When targeting Coolify, authenticate exclusively with `Authorization: Bearer <token>`.
- **Rule 3 (Quota Enforcement):** Every `POST` provisioning route must verify `current_count < organization.max_limit` and `organization.subscription_status === 'active'` on the server before calling any upstream API.

## 3. Stripe Lifecycle Sync (`stripe-lifecycle-sync`)
- **Rule 1 (Webhook Verification):** Always read the raw request body (`await req.text()`) and validate `stripe.webhooks.constructEvent()` before parsing JSON.
- **Rule 2 (Graceful Suspension):** Never hard-delete customer containers or databases immediately on a failed payment. Transition status to `past_due` first, suspend containers after the 7-day grace period, and reserve destructive deletion strictly for manual admin confirmation or 30+ days post-cancellation.
