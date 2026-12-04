import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import {
  appendAuditLog,
  createAdminOnboardedOrg,
  updateOrganizationPlanAndStatus,
} from "@/lib/control-plane-store";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";

function isSuperAdminUser(email?: string | null, isDemoMode?: boolean): boolean {
  if (isDemoMode) return true;
  if (!email) return false;
  const allowed = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

const onboardSchema = z.object({
  action: z.literal("onboard"),
  name: z.string().trim().min(2).max(80),
  ownerEmail: z.string().trim().email(),
  planTier: z.enum(["launch", "scale", "dedicated"]),
});

const statusOverrideSchema = z.object({
  action: z.literal("override_status"),
  orgId: z.string().uuid(),
  planTier: z.enum(["launch", "scale", "dedicated"]),
  subscriptionStatus: z.enum(["active", "past_due", "canceled", "incomplete"]),
});

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!isSuperAdminUser(ctx.user?.email, ctx.isDemoMode)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));

  if (body?.action === "onboard") {
    const parsed = onboardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid client details." },
        { status: 400 }
      );
    }

    try {
      const org = await createAdminOnboardedOrg({
        name: parsed.data.name,
        ownerEmail: parsed.data.ownerEmail,
        planTier: parsed.data.planTier,
      });

      await appendAuditLog({
        orgId: org.id,
        action: "admin.client.onboarded",
        provider: "admin",
        status: "success",
        metadata: {
          org_name: org.name,
          plan_tier: org.plan_tier,
        },
      });

      return NextResponse.json({ organization: org }, { status: 201 });
    } catch (err) {
      return NextResponse.json(
        {
          error: maskWhiteLabelMessage(
            err instanceof Error ? err.message : null,
            "Unable to onboard retainer client."
          ),
        },
        { status: 500 }
      );
    }
  }

  if (body?.action === "override_status") {
    const parsed = statusOverrideSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid status override request." },
        { status: 400 }
      );
    }

    const updated = await updateOrganizationPlanAndStatus({
      orgId: parsed.data.orgId,
      planTier: parsed.data.planTier,
      subscriptionStatus: parsed.data.subscriptionStatus,
    });

    await appendAuditLog({
      orgId: parsed.data.orgId,
      action: "admin.organization.updated",
      provider: "admin",
      status: "success",
      metadata: {
        plan_tier: parsed.data.planTier,
        subscription_status: parsed.data.subscriptionStatus,
      },
    });

    return NextResponse.json({ organization: updated });
  }

  return NextResponse.json({ error: "Unsupported admin action." }, { status: 400 });
}
