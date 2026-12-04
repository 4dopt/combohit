---
name: paas-orchestrator
description: Enforces idempotent container provisioning, strict Dokploy/Coolify authentication headers, and server-side quota checks before calling upstream PaaS APIs.
---

# PaaS Orchestrator

## Rules
1. **Idempotent Provisioning:** Before calling `createProjectAndApp` or `createIsolatedPostgres`, check `cloud_apps` / `cloud_databases` for an existing record matching the request (e.g., `(org_id, custom_domain)` or `(org_id, db_name)`) to prevent duplicate VPS containers on network retries.
2. **Strict Auth Headers:**
   - When targeting **Dokploy**, authenticate exclusively with the `x-api-key` header (never `Authorization: Bearer`) against `/api/...`.
   - When targeting **Coolify**, authenticate exclusively with `Authorization: Bearer <token>` against `/api/v1/...`.
3. **Quota Enforcement:** Every `POST` provisioning route must verify `current_count < organization.max_limit` AND `organization.subscription_status === 'active'` on the server before calling any upstream API.
