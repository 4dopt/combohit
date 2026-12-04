import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext, syncSandboxCookieOrg } from "@/lib/tenant";
import {
  appendAuditLog,
  updateOrganizationSettings,
} from "@/lib/control-plane-store";
import { sendTransactionalAlert } from "@/lib/notifications";

const updateSettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters.")
    .max(80),
  billingEmail: z
    .string()
    .trim()
    .email("Enter a valid billing/alert email.")
    .optional()
    .or(z.literal("")),
});

export async function PATCH(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings." },
      { status: 400 }
    );
  }

  const updated = await updateOrganizationSettings({
    orgId: ctx.organization.id,
    name: parsed.data.name,
    billingEmail: parsed.data.billingEmail || null,
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Unable to save workspace settings." },
      { status: 500 }
    );
  }

  await syncSandboxCookieOrg(updated);

  await appendAuditLog({
    orgId: ctx.organization.id,
    action: "organization.settings_updated",
    provider: "auth",
    status: "success",
    metadata: {
      org_name: updated.name,
      has_billing_email: Boolean(updated.billing_email),
    },
  });

  return NextResponse.json({ organization: updated });
}

export async function POST() {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const targetEmail = ctx.organization.billing_email || ctx.user.email;
  const result = await sendTransactionalAlert({
    orgId: ctx.organization.id,
    orgName: ctx.organization.name,
    toEmail: targetEmail,
    template: "workspace_test_alert",
    detail: `Dispatched to ${targetEmail}`,
  });

  return NextResponse.json({
    ok: result.delivered,
    recipient: targetEmail,
    mode: result.mode,
  });
}
