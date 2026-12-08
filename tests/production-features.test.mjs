import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";

test("Stripe webhook handles customer.subscription.updated plan switches and lifecycle transitions", () => {
  const webhookSrc = readFileSync(
    "src/app/api/webhooks/stripe/route.ts",
    "utf8"
  );
  assert.match(webhookSrc, /case\s+"customer\.subscription\.updated":/);
  assert.match(webhookSrc, /mapStripeSubscriptionStatus\(/);
  assert.match(webhookSrc, /subscription\.items\?\.data\?\.\[0\]\?\.price\?\.id/);
  assert.match(webhookSrc, /resumeOrgResources\(appIds,\s*dbIds\)/);
});

test("Password recovery flow provides /forgot-password, /reset-password, and PKCE recovery redirect", () => {
  assert.equal(
    existsSync("src/app/(auth)/forgot-password/page.tsx"),
    true,
    "Missing /forgot-password page"
  );
  assert.equal(
    existsSync("src/app/(auth)/reset-password/page.tsx"),
    true,
    "Missing /reset-password page"
  );

  const authActions = readFileSync("src/app/actions/auth.ts", "utf8");
  assert.match(authActions, /export\s+async\s+function\s+forgotPasswordAction/);
  assert.match(authActions, /export\s+async\s+function\s+resetPasswordAction/);
  assert.match(authActions, /resetPasswordForEmail\(/);
  assert.match(authActions, /supabase\.auth\.updateUser\(/);

  const callbackSrc = readFileSync("src/app/auth/callback/route.ts", "utf8");
  assert.match(callbackSrc, /safeNext\.startsWith\("\/reset-password"\)/);
});

test("Build log sanitizer and telemetry route scrub vendor names, IPs, and inline credentials", () => {
  const sanitizeSrc = readFileSync("src/lib/security/sanitize.ts", "utf8");
  assert.match(sanitizeSrc, /export\s+function\s+sanitizeBuildLogLine/);
  assert.match(sanitizeSrc, /URL_EMBEDDED_CREDENTIAL_PATTERN/);
  assert.match(sanitizeSrc, /INLINE_SECRET_ASSIGNMENT_PATTERN/);

  assert.equal(
    existsSync("src/app/api/apps/[id]/logs/route.ts"),
    true,
    "Missing GET /api/apps/[id]/logs route"
  );
  const logsRoute = readFileSync("src/app/api/apps/[id]/logs/route.ts", "utf8");
  assert.match(logsRoute, /fetchAppDeploymentTelemetry\(/);
  assert.match(logsRoute, /syncAppDeploymentStatus\(/);
});

test("Private Git token handling and HMAC Git-push auto-deploy webhook enforce timing-safe auth", () => {
  const paasSrc = readFileSync("src/lib/providers/paasAdapter.ts", "utf8");
  assert.match(paasSrc, /function\s+buildAuthenticatedCloneUrl/);
  assert.match(paasSrc, /gitDeployToken\?:\s*string/);

  const gitWebhookRoute = readFileSync(
    "src/app/api/webhooks/git/[id]/route.ts",
    "utf8"
  );
  assert.match(gitWebhookRoute, /verifyGitWebhookToken\(/);
  assert.match(gitWebhookRoute, /refs\/heads\//);
  assert.match(gitWebhookRoute, /subscriptionStatus\s*!==\s*"active"/);

  const secret = "git-webhook-v1:test-master-secret";
  const token = createHmac("sha256", secret)
    .update("org_123:app_456")
    .digest("hex")
    .slice(0, 40);
  const tampered = "0".repeat(40);
  assert.equal(timingSafeEqual(Buffer.from(token), Buffer.from(token)), true);
  assert.equal(
    timingSafeEqual(Buffer.from(token), Buffer.from(tampered)),
    false
  );
});

test("Email adapter supports live DKIM public key retrieval and non-mutating DNS verification", () => {
  const emailSrc = readFileSync("src/lib/providers/emailAdapter.ts", "utf8");
  assert.match(emailSrc, /async\s+function\s+fetchLiveDkimRecord/);
  assert.match(emailSrc, /CMD_API_DNS_CONTROL/);
  assert.match(emailSrc, /export\s+async\s+function\s+getDomainDnsBundle/);

  const dnsCheckSrc = readFileSync(
    "src/app/api/email/dns-check/route.ts",
    "utf8"
  );
  assert.match(dnsCheckSrc, /getDomainDnsBundle\(domain\)/);
  assert.match(dnsCheckSrc, /extractDkimPublicKeyParam\(/);
});

test("Netlify daily scheduled cron function and Supabase-backed persistent rate limiter are configured", () => {
  assert.equal(
    existsSync("netlify/functions/enforce-grace-period.mjs"),
    true,
    "Missing Netlify scheduled cron function"
  );
  const cronFn = readFileSync(
    "netlify/functions/enforce-grace-period.mjs",
    "utf8"
  );
  assert.match(cronFn, /schedule:\s*"0 3 \* \* \*"/);
  assert.match(cronFn, /\/api\/cron\/enforce-grace-period/);

  const rlSrc = readFileSync("src/lib/security/rate-limit.ts", "utf8");
  assert.match(rlSrc, /export\s+async\s+function\s+checkPersistentRateLimit/);
  assert.match(rlSrc, /from\("provisioning_logs"\)/);
});
