import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  appendAuditLog,
  hasProcessedStripeEvent,
  markStripeEventProcessed,
  updateOrganizationPlanAndStatus,
} from "@/lib/control-plane-store";
import {
  resumeOrgResources,
  suspendOrgResources,
} from "@/lib/providers/paasAdapter";
import { suspendDomainMail } from "@/lib/providers/emailAdapter";
import { sendTransactionalAlert } from "@/lib/notifications";
import type { PlanTier } from "@/lib/brand";
import type { SubscriptionStatus } from "@/types/database";

/**
 * Stripe Webhook Orchestrator (`stripe-lifecycle-sync`)
 *
 * Rule 1: Read raw request body (`await req.text()`) and validate
 *         `stripe.webhooks.constructEvent()` BEFORE parsing JSON.
 * Rule 2: Graceful suspension — transition `invoice.payment_failed` to `past_due`
 *         first; only suspend containers after 7-day grace period or explicit cancellation.
 */

function mapPriceIdToTier(
  priceId?: string | null,
  fallback: PlanTier = "launch"
): PlanTier {
  if (!priceId) return fallback;
  if (priceId === process.env.STRIPE_PRICE_DEDICATED) return "dedicated";
  if (priceId === process.env.STRIPE_PRICE_SCALE) return "scale";
  if (priceId === process.env.STRIPE_PRICE_LAUNCH) return "launch";
  return fallback;
}

function mapStripeSubscriptionStatus(
  stripeStatus: Stripe.Subscription.Status
): SubscriptionStatus {
  switch (stripeStatus) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
    case "unpaid":
    case "paused":
      return "past_due";
    case "canceled":
      return "canceled";
    case "incomplete":
    case "incomplete_expired":
    default:
      return "incomplete";
  }
}

async function fetchOrgResourceIds(orgId: string) {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { appIds: [] as string[], dbIds: [] as string[], domains: [] as string[] };
  }

  const [apps, dbs, mailboxes] = await Promise.all([
    admin.from("cloud_apps").select("upstream_app_id").eq("org_id", orgId),
    admin.from("cloud_databases").select("upstream_db_id").eq("org_id", orgId),
    admin.from("cloud_mailboxes").select("domain").eq("org_id", orgId),
  ]);

  return {
    appIds: (apps.data ?? []).map((a) => String(a.upstream_app_id)),
    dbIds: (dbs.data ?? []).map((d) => String(d.upstream_db_id)),
    domains: Array.from(
      new Set((mailboxes.data ?? []).map((m) => String(m.domain)))
    ),
  };
}

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  // Rule 1: ALWAYS read raw text body prior to any JSON parsing
  const rawBody = await req.text();

  if (!signature || !stripeSecret || !webhookSecret) {
    return NextResponse.json(
      { error: "Missing webhook signature or Stripe configuration." },
      { status: 400 }
    );
  }

  const stripe = new Stripe(stripeSecret);
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  // Idempotency guard: skip duplicate Stripe webhook deliveries
  if (await hasProcessedStripeEvent(event.id)) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.org_id;
        const tierFromMeta = session.metadata?.plan_tier as PlanTier | undefined;
        const planTier: PlanTier =
          tierFromMeta && ["launch", "scale", "dedicated"].includes(tierFromMeta)
            ? tierFromMeta
            : mapPriceIdToTier(session.metadata?.price_id);

        if (orgId) {
          const updatedOrg = await updateOrganizationPlanAndStatus({
            orgId,
            planTier,
            subscriptionStatus: "active",
            stripeCustomerId:
              typeof session.customer === "string" ? session.customer : null,
            stripeSubscriptionId:
              typeof session.subscription === "string"
                ? session.subscription
                : null,
          });

          const notifyEmail =
            session.customer_details?.email ?? updatedOrg?.billing_email;
          if (notifyEmail && updatedOrg) {
            await sendTransactionalAlert({
              orgId,
              orgName: updatedOrg.name,
              toEmail: notifyEmail,
              template: "subscription_activated",
            });
          }

          await appendAuditLog({
            orgId,
            action: "checkout.session.completed",
            provider: "stripe",
            status: "success",
            metadata: {
              stripe_event_id: event.id,
              plan_tier: planTier,
            },
          });
        }
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : null;
        const admin = createServiceRoleClient();

        if (admin && (customerId || subscription.metadata?.org_id)) {
          const query = admin
            .from("organizations")
            .select("id, plan_tier, subscription_status");
          const { data: org } = customerId
            ? await query.eq("stripe_customer_id", customerId).maybeSingle()
            : await query
                .eq("id", String(subscription.metadata?.org_id))
                .maybeSingle();

          if (org) {
            const currentTier = org.plan_tier as PlanTier;
            const metaTier = subscription.metadata?.plan_tier as
              | PlanTier
              | undefined;
            const firstPriceId =
              subscription.items?.data?.[0]?.price?.id ?? null;

            const nextTier: PlanTier =
              metaTier && ["launch", "scale", "dedicated"].includes(metaTier)
                ? metaTier
                : mapPriceIdToTier(firstPriceId, currentTier);

            const nextStatus = mapStripeSubscriptionStatus(subscription.status);
            const wasInactive = org.subscription_status !== "active";

            await updateOrganizationPlanAndStatus({
              orgId: org.id,
              planTier: nextTier,
              subscriptionStatus: nextStatus,
              stripeCustomerId: customerId,
              stripeSubscriptionId: subscription.id,
            });

            if (wasInactive && nextStatus === "active") {
              const { appIds, dbIds } = await fetchOrgResourceIds(org.id);
              await resumeOrgResources(appIds, dbIds);
            } else if (
              org.subscription_status !== "canceled" &&
              nextStatus === "canceled"
            ) {
              const { appIds, dbIds, domains } = await fetchOrgResourceIds(
                org.id
              );
              await suspendOrgResources(appIds, dbIds);
              for (const domain of domains) {
                await suspendDomainMail(domain);
              }
            }

            await appendAuditLog({
              orgId: org.id,
              action: "customer.subscription.updated",
              provider: "stripe",
              status: "success",
              metadata: {
                stripe_event_id: event.id,
                previous_tier: currentTier,
                plan_tier: nextTier,
                subscription_status: nextStatus,
              },
            });
          }
        }
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string" ? invoice.customer : null;
        const admin = createServiceRoleClient();

        if (customerId && admin) {
          const { data: org } = await admin
            .from("organizations")
            .select("id, plan_tier, subscription_status")
            .eq("stripe_customer_id", customerId)
            .maybeSingle();

          if (org) {
            const wasSuspendedOrPastDue = org.subscription_status !== "active";
            await updateOrganizationPlanAndStatus({
              orgId: org.id,
              planTier: org.plan_tier as PlanTier,
              subscriptionStatus: "active",
            });

            if (wasSuspendedOrPastDue) {
              const { appIds, dbIds } = await fetchOrgResourceIds(org.id);
              await resumeOrgResources(appIds, dbIds);
            }

            await appendAuditLog({
              orgId: org.id,
              action: "invoice.paid",
              provider: "stripe",
              status: "success",
              metadata: {
                stripe_event_id: event.id,
                resumed_resources: wasSuspendedOrPastDue,
              },
            });
          }
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string" ? invoice.customer : null;
        const admin = createServiceRoleClient();

        if (customerId && admin) {
          const { data: org } = await admin
            .from("organizations")
            .select("id, name, billing_email, plan_tier")
            .eq("stripe_customer_id", customerId)
            .maybeSingle();

          if (org) {
            // Rule 2: Graceful suspension — transition to past_due first;
            // only suspend containers after 7-day grace window from invoice creation
            await updateOrganizationPlanAndStatus({
              orgId: org.id,
              planTier: org.plan_tier as PlanTier,
              subscriptionStatus: "past_due",
            });

            const recipientEmail =
              invoice.customer_email ??
              (org as { billing_email?: string | null }).billing_email;
            if (recipientEmail) {
              await sendTransactionalAlert({
                orgId: org.id,
                orgName: (org as { name: string }).name,
                toEmail: recipientEmail,
                template: "payment_failed_warning",
              });
            }

            const invoiceAgeDays =
              (Date.now() - invoice.created * 1000) / (1000 * 60 * 60 * 24);
            let suspendedAfterGrace = false;

            if (invoiceAgeDays >= 7) {
              const { appIds, dbIds } = await fetchOrgResourceIds(org.id);
              await suspendOrgResources(appIds, dbIds);
              suspendedAfterGrace = true;
            }

            await appendAuditLog({
              orgId: org.id,
              action: "invoice.payment_failed",
              provider: "stripe",
              status: "error",
              metadata: {
                stripe_event_id: event.id,
                grace_period_days: 7,
                suspended_after_grace: suspendedAfterGrace,
              },
            });
          }
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : null;
        const admin = createServiceRoleClient();

        if (customerId && admin) {
          const { data: org } = await admin
            .from("organizations")
            .select("id, plan_tier")
            .eq("stripe_customer_id", customerId)
            .maybeSingle();

          if (org) {
            // Suspend workloads non-destructively (reserve hard deletion for 30+ days / manual admin)
            await updateOrganizationPlanAndStatus({
              orgId: org.id,
              planTier: org.plan_tier as PlanTier,
              subscriptionStatus: "canceled",
            });

            const { appIds, dbIds, domains } = await fetchOrgResourceIds(org.id);
            await suspendOrgResources(appIds, dbIds);
            for (const domain of domains) {
              await suspendDomainMail(domain);
            }

            await appendAuditLog({
              orgId: org.id,
              action: "customer.subscription.deleted",
              provider: "stripe",
              status: "success",
              metadata: {
                stripe_event_id: event.id,
                containers_suspended: appIds.length + dbIds.length,
              },
            });
          }
        }
        break;
      }
    }

    await markStripeEventProcessed(event.id);
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to process billing lifecycle event." },
      { status: 500 }
    );
  }
}
