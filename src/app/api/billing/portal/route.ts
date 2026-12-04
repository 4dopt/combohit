import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getTenantContext } from "@/lib/tenant";
import { BRAND } from "@/lib/brand";

export async function POST() {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
  const customerId = ctx.organization.stripe_customer_id;
  const hasLiveStripe =
    Boolean(stripeKey) &&
    !stripeKey.includes("sk_test_...") &&
    Boolean(customerId) &&
    !customerId?.startsWith("cus_demo_") &&
    !customerId?.startsWith("cus_sandbox_");

  if (!hasLiveStripe || !customerId) {
    return NextResponse.json({
      url: "/dashboard/billing",
      simulated: true,
    });
  }

  const stripe = new Stripe(stripeKey);
  const portal = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${BRAND.appUrl}/dashboard/billing`,
  });

  return NextResponse.json({ url: portal.url });
}
