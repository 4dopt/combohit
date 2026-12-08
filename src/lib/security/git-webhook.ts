import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { BRAND } from "@/lib/brand";

function getWebhookSigningKey(): string {
  const master = process.env.ENCRYPTION_MASTER_KEY;
  if (master && master.length >= 16) {
    return `git-webhook-v1:${master}`;
  }
  if (process.env.NODE_ENV !== "production") {
    return "git-webhook-v1:local-dev-ephemeral-signing-key";
  }
  throw new Error("Server webhook signing key is not configured.");
}

export function generateGitWebhookToken(orgId: string, appId: string): string {
  return createHmac("sha256", getWebhookSigningKey())
    .update(`${orgId}:${appId}`)
    .digest("hex")
    .slice(0, 40);
}

export function verifyGitWebhookToken(
  orgId: string,
  appId: string,
  providedToken: string | null | undefined
): boolean {
  if (!providedToken) return false;
  const expected = generateGitWebhookToken(orgId, appId);
  const a = Buffer.from(providedToken.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function buildGitDeployWebhookUrl(orgId: string, appId: string): string {
  const token = generateGitWebhookToken(orgId, appId);
  const base = BRAND.appUrl.replace(/\/+$/, "");
  return `${base}/api/webhooks/git/${appId}?token=${token}`;
}
