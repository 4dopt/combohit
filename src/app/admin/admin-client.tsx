"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CheckCircle2,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldAlert,
} from "lucide-react";
import type { Organization, ProvisioningLog } from "@/types/database";
import { PLAN_CATALOG, type PlanTier } from "@/lib/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminClient({
  initialOrganizations,
  initialLogs,
}: {
  initialOrganizations: Organization[];
  initialLogs: ProvisioningLog[];
}) {
  const router = useRouter();
  const [orgs, setOrgs] = useState<Organization[]>(initialOrganizations);
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [planTier, setPlanTier] = useState<PlanTier>("scale");
  const [onboarding, setOnboarding] = useState(false);
  const [updatingOrgId, setUpdatingOrgId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleOnboardRetainerClient(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOnboarding(true);
    try {
      const res = await fetch("/api/admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "onboard",
          name,
          ownerEmail,
          planTier,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to onboard client.");
        return;
      }
      if (data.organization) {
        setOrgs((prev) => [data.organization, ...prev]);
      }
      setName("");
      setOwnerEmail("");
      router.refresh();
    } finally {
      setOnboarding(false);
    }
  }

  async function handleStatusOverride(
    org: Organization,
    nextStatus: "active" | "past_due" | "canceled"
  ) {
    setUpdatingOrgId(org.id);
    try {
      const res = await fetch("/api/admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "override_status",
          orgId: org.id,
          planTier: org.plan_tier,
          subscriptionStatus: nextStatus,
        }),
      });
      const data = await res.json();
      if (res.ok && data.organization) {
        setOrgs((prev) =>
          prev.map((item) =>
            item.id === org.id ? data.organization : item
          )
        );
        router.refresh();
      }
    } finally {
      setUpdatingOrgId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Column: 1-Click Retainer Onboarding */}
      <div className="lg:col-span-4 space-y-6">
        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-teal-600" />
              <CardTitle className="text-base">
                1-Click Retainer Onboarding
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Provision an active client workspace directly on agency billing
              (bypassing Stripe Checkout).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleOnboardRetainerClient} className="space-y-4">
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="clientName">Client Organization Name</Label>
                <Input
                  id="clientName"
                  placeholder="Meridian Ventures LLC"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="clientOwnerEmail">Client Owner Email</Label>
                <Input
                  id="clientOwnerEmail"
                  type="email"
                  placeholder="cto@meridianventures.io"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="clientTier">Assigned Plan Bundle</Label>
                <select
                  id="clientTier"
                  value={planTier}
                  onChange={(e) => setPlanTier(e.target.value as PlanTier)}
                  className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 py-1 text-xs font-mono text-zinc-950"
                >
                  <option value="launch">Launch (1 App / 0 DB / 5 Mail)</option>
                  <option value="scale">Scale (3 Apps / 2 DB / 25 Mail)</option>
                  <option value="dedicated">
                    Dedicated (10 Apps / 5 DB / 100 Mail)
                  </option>
                </select>
              </div>

              <Button type="submit" className="w-full" disabled={onboarding}>
                {onboarding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 text-teal-400" />
                )}
                <span>Provision Active Client</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Right Column: Tenant Fleet & Sanitized Audit Feed */}
      <div className="lg:col-span-8 space-y-6">
        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Tenant Organizations ({orgs.length})
              </CardTitle>
              <span className="font-mono text-[11px] text-zinc-400">
                SUPER-ADMIN OVERRIDE
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-zinc-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">Organization</th>
                    <th className="px-3.5 py-2.5 font-medium">Tier</th>
                    <th className="px-3.5 py-2.5 font-medium">Quotas</th>
                    <th className="px-3.5 py-2.5 font-medium">Status</th>
                    <th className="px-3.5 py-2.5 text-right font-medium">
                      Lifecycle Control
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 bg-white">
                  {orgs.map((org) => (
                    <tr key={org.id} className="hover:bg-zinc-50/70">
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-zinc-950">
                          {org.name}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400">
                          {org.id.slice(0, 12)}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-medium capitalize">
                        {PLAN_CATALOG[org.plan_tier].name}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px] text-zinc-600">
                        {org.max_apps}A / {org.max_databases}DB /{" "}
                        {org.max_mailboxes}M
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge
                          variant={
                            org.subscription_status === "active"
                              ? "success"
                              : org.subscription_status === "past_due"
                              ? "warning"
                              : "destructive"
                          }
                          className="text-[10px] capitalize"
                        >
                          {org.subscription_status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        {org.subscription_status === "active" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            disabled={updatingOrgId === org.id}
                            onClick={() =>
                              handleStatusOverride(org, "past_due")
                            }
                          >
                            <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                            Mark Past Due
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            disabled={updatingOrgId === org.id}
                            onClick={() => handleStatusOverride(org, "active")}
                          >
                            <PlayCircle className="h-3.5 w-3.5 text-teal-400" />
                            Resume Active
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="h-4 w-4 text-zinc-700" />
              Global Provisioning &amp; Webhook Audit Logs
            </CardTitle>
            <CardDescription className="text-xs">
              Sanitized control-plane events across Stripe, Compute, and Mail
              adapters (zero plaintext secrets stored).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs text-zinc-200 max-h-72 overflow-y-auto">
              {initialLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0 border-zinc-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        log.status === "success"
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    />
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase text-teal-300">
                      {log.provider}
                    </span>
                    <span className="truncate text-zinc-100">{log.action}</span>
                    <span className="truncate text-zinc-500 text-[11px]">
                      {JSON.stringify(log.metadata ?? {})}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] text-zinc-500">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
