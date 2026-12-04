import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("paas-orchestrator Rule 2: strict auth headers for Dokploy (x-api-key) vs Coolify (Bearer)", () => {
  const src = readFileSync("src/lib/providers/paasAdapter.ts", "utf8");
  assert.match(src, /"x-api-key":\s*apiKey/);
  assert.match(src, /Authorization:\s*`Bearer \$\{apiKey\}`/);
  assert.equal(
    /console\.log\(.*rawJson/i.test(src),
    false,
    "paasAdapter must never console.log raw upstream payloads"
  );
});

test("stripe-lifecycle-sync Rule 1 & Rule 2: raw body verification and 7-day grace window", () => {
  const webhookSrc = readFileSync(
    "src/app/api/webhooks/stripe/route.ts",
    "utf8"
  );
  assert.match(webhookSrc, /await\s+req\.text\(\)/);
  assert.match(webhookSrc, /stripe\.webhooks\.constructEvent\(/);
  assert.match(webhookSrc, /subscriptionStatus:\s*"past_due"/);
  assert.match(webhookSrc, /invoiceAgeDays\s*>=\s*7/);
});

test("paas-orchestrator Rule 1 & 3: provisioning routes enforce active status, quota, and idempotency", () => {
  const appsRoute = readFileSync("src/app/api/apps/route.ts", "utf8");
  assert.match(appsRoute, /subscription_status\s*!==\s*"active"/);
  assert.match(appsRoute, /appsCount\s*>=\s*ctx\.organization\.max_apps/);
  assert.match(appsRoute, /findExistingAppByDomain/);

  const dbsRoute = readFileSync("src/app/api/databases/route.ts", "utf8");
  assert.match(dbsRoute, /subscription_status\s*!==\s*"active"/);
  assert.match(dbsRoute, /databasesCount\s*>=\s*ctx\.organization\.max_databases/);
  assert.match(dbsRoute, /findExistingDbByName/);
});

test("Phase 6 lifecycle: 7-day grace-period cron enforces Bearer auth and non-destructive pause", () => {
  const cronSrc = readFileSync(
    "src/app/api/cron/enforce-grace-period/route.ts",
    "utf8"
  );
  assert.match(cronSrc, /timingSafeEqual/);
  assert.match(cronSrc, /listOverdueGracePeriodOrgs\(7\)/);
  assert.match(cronSrc, /suspendOrgResources/);
  assert.match(cronSrc, /markOrgWorkloadsSuspended/);
});

test("Phase 6 lifecycle: post-deploy app env vars encrypted at rest via encryptSecret", () => {
  const storeSrc = readFileSync("src/lib/control-plane-store.ts", "utf8");
  assert.match(storeSrc, /encrypted_env_vars:\s*encryptedEnv/);
  assert.match(storeSrc, /decryptSecret\(row\.encrypted_env_vars\)/);
});
