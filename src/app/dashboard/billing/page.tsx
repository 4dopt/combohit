import { Suspense } from "react";
import { getTenantContext } from "@/lib/tenant";
import { BillingClient } from "./billing-client";

export default async function BillingPage() {
  const ctx = await getTenantContext();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Billing &amp; Resource Quotas
        </h1>
        <p className="text-sm text-zinc-500">
          Manage your monthly subscription bundle, unlock isolated PostgreSQL
          instances, and access Stripe invoices.
        </p>
      </div>

      <Suspense fallback={null}>
        <BillingClient organization={ctx.organization!} />
      </Suspense>
    </div>
  );
}
