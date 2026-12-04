import { NextResponse } from "next/server";
import Stripe from "stripe";
import { z } from "zod";
import { getTenantContext, syncSandboxCookieOrg } from "@/lib/tenant";
import {
  appendAuditLog,
  updateOrganizationPlanAndStatus,
} from "@/lib/control-plane-store";
import { BRAND, type PlanTier } from "@/lib/brand";

const bodySchema = z.object({
  planTier: z.enum(["launch", "scale", "dedicated"]),
});

function getStripePriceId(tier: PlanTier): string | undefined {
  switch (tier) {
    case "launch":
      return process.env.STRIPE_PRICE_LAUNCH;
    case "scale":
      return process.env.STRIPE_PRICE_SCALE;
    case "dedicated":
      return process.env.STRIPE_PRICE_DEDICATED;
  }
}

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
  }

  const { planTier } = parsed.data;
  const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
  const priceId = getStripePriceId(planTier) ?? "";
  const hasLiveStripe =
    Boolean(stripeKey) &&
    !stripeKey.includes("sk_test_...") &&
    Boolean(priceId) &&
    !priceId.includes("price_");

  // Local / sandbox instant checkout simulation when Stripe keys aren't configured yet
  if (!hasLiveStripe) {
    const updated = await updateOrganizationPlanAndStatus({
      orgId: ctx.organization.id,
      planTier,
      subscriptionStatus: "active",
      stripeCustomerId:
        ctx.organization.stripe_customer_id ?? "cus_sandbox_active",
      stripeSubscriptionId:
        ctx.organization.stripe_subscription_id ?? "sub_sandbox_active",
    });

    if (updated) {
      await syncSandboxCookieOrg(updated);
    }

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "subscription.plan_updated",
      provider: "stripe",
      status: "success",
      metadata: { plan_tier: planTier, mode: "sandbox" },
    });

    return NextResponse.json({
      url: `/dashboard/billing?upgraded=${planTier}`,
      simulated: true,
    });
  }

  const stripe = new Stripe(stripeKey);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: ctx.organization.stripe_customer_id ?? undefined,
    customer_email: ctx.organization.stripe_customer_id
      ? undefined
      : ctx.user.email,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: {
      org_id: ctx.organization.id,
      plan_tier: planTier,
      price_id: priceId,
    },
    success_url: `${BRAND.appUrl}/dashboard/billing?upgraded=${planTier}`,
    cancel_url: `${BRAND.appUrl}/dashboard/billing?canceled=1`,
  });

  return NextResponse.json({ url: session.url });
}
