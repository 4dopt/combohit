import "server-only";
import { BRAND } from "@/lib/brand";
import { appendAuditLog } from "@/lib/control-plane-store";

export type NotificationTemplate =
  | "subscription_activated"
  | "payment_failed_warning"
  | "grace_period_suspended"
  | "workspace_test_alert";

interface SendAlertInput {
  orgId: string;
  toEmail: string;
  orgName: string;
  template: NotificationTemplate;
  detail?: string;
}

function renderEmailCopy(input: SendAlertInput): {
  subject: string;
  html: string;
} {
  switch (input.template) {
    case "subscription_activated":
      return {
        subject: `[${BRAND.name}] Workspace Active — ${input.orgName}`,
        html: `<p>Your <strong>${input.orgName}</strong> subscription is active on ${BRAND.name}. Git deployments, isolated PostgreSQL instances, and custom domain mailboxes are unlocked at <a href="${BRAND.appUrl}/dashboard">${BRAND.portalHost}</a>.</p>`,
      };
    case "payment_failed_warning":
      return {
        subject: `[Action Required] Renewal Payment Failed — 7-Day Grace Window (${input.orgName})`,
        html: `<p>We were unable to process the latest subscription renewal for <strong>${input.orgName}</strong>.</p><p>Your production applications and databases remain online during a <strong>7-day grace period</strong>. Update your payment method in the <a href="${BRAND.appUrl}/dashboard/billing">Billing Console</a> to prevent temporary container suspension.</p>`,
      };
    case "grace_period_suspended":
      return {
        subject: `[${BRAND.name}] Workloads Paused After 7-Day Grace Window — ${input.orgName}`,
        html: `<p>The 7-day billing grace window for <strong>${input.orgName}</strong> has elapsed. Containers and domain mail routing have been non-destructively paused (no data has been deleted).</p><p>Pay your open invoice at <a href="${BRAND.appUrl}/dashboard/billing">${BRAND.portalHost}</a> for automatic instant resumption.</p>`,
      };
    case "workspace_test_alert":
      return {
        subject: `[${BRAND.name}] Alert Routing Verified — ${input.orgName}`,
        html: `<p>This confirms operational and billing notifications for <strong>${input.orgName}</strong> are active (${input.detail ?? "verified"}).</p>`,
      };
  }
}

export async function sendTransactionalAlert(
  input: SendAlertInput
): Promise<{ delivered: boolean; mode: "live" | "logged" }> {
  const apiKey = process.env.TRANSACTIONAL_EMAIL_API_KEY ?? "";
  const apiEndpoint =
    process.env.TRANSACTIONAL_EMAIL_ENDPOINT ?? "https://api.resend.com/emails";
  const copy = renderEmailCopy(input);

  const isLive =
    Boolean(apiKey) && !apiKey.includes("re_your_transactional_key");

  if (isLive) {
    const res = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${BRAND.name} Operations <notifications@${BRAND.domain}>`,
        to: [input.toEmail],
        subject: copy.subject,
        html: copy.html,
      }),
      cache: "no-store",
    });

    await appendAuditLog({
      orgId: input.orgId,
      action: `notification.${input.template}`,
      provider: "email",
      status: res.ok ? "success" : "error",
      metadata: {
        recipient: input.toEmail,
        delivery: "live",
      },
    });

    return { delivered: res.ok, mode: "live" };
  }

  await appendAuditLog({
    orgId: input.orgId,
    action: `notification.${input.template}`,
    provider: "email",
    status: "success",
    metadata: {
      recipient: input.toEmail,
      delivery: "sandbox_outbox",
    },
  });

  return { delivered: true, mode: "logged" };
}
