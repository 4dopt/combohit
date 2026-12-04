"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PLAN_CATALOG, type PlanTier } from "@/lib/brand";
import type { Organization } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const TIERS: PlanTier[] = ["launch", "scale", "dedicated"];

export function BillingClient({ organization }: { organization: Organization }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const upgraded = searchParams.get("upgraded");
  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSelectPlan(tier: PlanTier) {
    setError(null);
    setLoadingTier(tier);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier: tier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to start checkout.");
        return;
      }
      if (data.url) {
        if (data.url.startsWith("http")) {
          window.location.href = data.url;
        } else {
          router.push(data.url);
          router.refresh();
        }
      }
    } catch {
      setError("Network error while contacting billing service.");
    } finally {
      setLoadingTier(null);
    }
  }

  async function handleOpenPortal() {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = await res.json();
      if (data.url?.startsWith("http")) {
        window.location.href = data.url;
      } else {
        setError(
          "Live Stripe Customer Portal opens once STRIPE_SECRET_KEY is configured in .env.local. In Sandbox mode, switch plans directly below."
        );
      }
    } finally {
      setPortalLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {upgraded && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            Workspace plan updated to{" "}
            <strong className="uppercase">{upgraded}</strong> and subscription
            status set to <strong>Active</strong>. Resource quotas are unlocked!
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-700">
          {error}
        </div>
      )}

      {/* Current Subscription Summary Banner */}
      <Card className="border-zinc-200/90 shadow-none">
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-base font-semibold text-zinc-950">
                Current Plan: {PLAN_CATALOG[organization.plan_tier].name}
              </span>
              <Badge
                variant={
                  organization.subscription_status === "active"
                    ? "success"
                    : "warning"
                }
                className="capitalize"
              >
                {organization.subscription_status.replace("_", " ")}
              </Badge>
            </div>
            <p className="text-xs text-zinc-500">
              Quotas: <strong>{organization.max_apps}</strong> Git Apps &bull;{" "}
              <strong>{organization.max_databases}</strong> Isolated Postgres
              DBs &bull; <strong>{organization.max_mailboxes}</strong> Domain
              Mailboxes
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenPortal}
            disabled={portalLoading}
          >
            {portalLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            <span>Stripe Customer Portal</span>
            <ExternalLink className="h-3 w-3 text-zinc-400" />
          </Button>
        </CardContent>
      </Card>

      {/* Plan Matrix */}
      <div className="grid gap-5 md:grid-cols-3">
        {TIERS.map((tier) => {
          const spec = PLAN_CATALOG[tier];
          const isCurrent =
            organization.plan_tier === tier &&
            organization.subscription_status === "active";
          const isPopular = tier === "scale";

          return (
            <Card
              key={tier}
              className={
                isPopular
                  ? "border-zinc-950 ring-1 ring-zinc-950 shadow-xs"
                  : "border-zinc-200/90 shadow-none"
              }
            >
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{spec.name}</CardTitle>
                  {isPopular && (
                    <Badge variant="default" className="gap-1">
                      <Sparkles className="h-3 w-3 text-teal-400" />
                      Recommended
                    </Badge>
                  )}
                </div>
                <CardDescription className="text-xs min-h-[32px]">
                  {spec.tagline}
                </CardDescription>
                <div className="pt-1 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold tracking-tight text-zinc-950">
                    ${spec.monthlyPriceUsd}
                  </span>
                  <span className="text-xs text-zinc-500">/ month</span>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 p-2.5 font-mono text-[11px] text-zinc-700 space-y-1">
                  <div className="flex justify-between">
                    <span>Git Web Apps</span>
                    <span className="font-semibold">{spec.maxApps}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Isolated Postgres</span>
                    <span className="font-semibold">{spec.maxDatabases}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Domain Mailboxes</span>
                    <span className="font-semibold">{spec.maxMailboxes}</span>
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-zinc-600">
                  {spec.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  className="w-full"
                  variant={
                    isCurrent
                      ? "outline"
                      : isPopular
                      ? "default"
                      : "secondary"
                  }
                  disabled={isCurrent || loadingTier !== null}
                  onClick={() => handleSelectPlan(tier)}
                >
                  {loadingTier === tier ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Updating Subscription...
                    </>
                  ) : isCurrent ? (
                    "Current Active Plan"
                  ) : organization.plan_tier === tier ? (
                    `Activate ${spec.name}`
                  ) : (
                    `Switch to ${spec.name}`
                  )}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-xs text-zinc-500 pt-1">
        <ShieldCheck className="h-4 w-4 text-zinc-600 shrink-0" />
        <span>
          Graceful Billing Lifecycle Protection: failed renewals enter a 7-day
          grace period before container suspension and never trigger immediate
          data deletion.
        </span>
      </div>
    </div>
  );
}
