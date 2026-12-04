"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Send,
  Server,
} from "lucide-react";
import type { Organization } from "@/types/database";
import { BRAND } from "@/lib/brand";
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

export function SettingsClient({
  organization,
  ownerEmail,
}: {
  organization: Organization;
  ownerEmail: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(organization.name);
  const [billingEmail, setBillingEmail] = useState(
    organization.billing_email ?? ownerEmail
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [testingAlert, setTestingAlert] = useState(false);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const res = await fetch("/api/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, billingEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to save workspace settings.");
        return;
      }
      setSavedNotice("Workspace profile and notification routing updated.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTestAlert() {
    setTestingAlert(true);
    setAlertNotice(null);
    try {
      const res = await fetch("/api/settings/organization", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setAlertNotice(
          data.mode === "live"
            ? `Live verification email delivered to ${data.recipient}.`
            : `Test alert logged to sanitized outbox for ${data.recipient} (add TRANSACTIONAL_EMAIL_API_KEY in .env.local for live SMTP/API delivery).`
        );
        router.refresh();
      }
    } finally {
      setTestingAlert(false);
    }
  }

  const endpoints = [
    { label: "Customer Cloud Console", key: "portal", value: BRAND.portalHost },
    { label: "Global Edge Ingress (CNAME)", key: "edge", value: BRAND.edgeHost },
    { label: "Isolated Postgres Cluster", key: "db", value: BRAND.dbHost },
    { label: "MX / IMAP / SMTP Cluster", key: "mail", value: BRAND.mailHost },
    { label: "White-Label Webmail URL", key: "webmail", value: BRAND.webmailUrl },
    {
      label: "Stripe Lifecycle Webhook",
      key: "webhook",
      value: `${BRAND.appUrl}/api/webhooks/stripe`,
    },
    {
      label: "7-Day Grace-Period Cron",
      key: "cron",
      value: `${BRAND.appUrl}/api/cron/enforce-grace-period`,
    },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Organization Profile & Alert Routing */}
      <div className="lg:col-span-7 space-y-6">
        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-zinc-700" />
              <CardTitle className="text-base">
                Organization Identity &amp; Alert Routing
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Update your workspace display name and configure where renewal
              warnings and deployment notifications are delivered.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              {savedNotice && (
                <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{savedNotice}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="orgDisplayName">Organization Name</Label>
                <Input
                  id="orgDisplayName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="orgBillingEmail">
                  Billing &amp; Incident Notification Email
                </Label>
                <Input
                  id="orgBillingEmail"
                  type="email"
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="billing@yourdomain.com"
                />
                <p className="text-[11px] text-zinc-500">
                  Receives 7-day grace-period payment warnings, SSL renewal
                  notices, and container lifecycle alerts.
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-4">
                <span className="font-mono text-[11px] text-zinc-400">
                  Tenant UUID: {organization.id}
                </span>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-teal-600" />
                <CardTitle className="text-base">
                  Transactional Notification Verification
                </CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={testingAlert}
                onClick={handleSendTestAlert}
              >
                {testingAlert ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Send Test Alert</span>
              </Button>
            </div>
            <CardDescription className="text-xs">
              Verify end-to-end delivery of billing warnings and workspace
              status emails.
            </CardDescription>
          </CardHeader>
          {alertNotice && (
            <CardContent>
              <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                {alertNotice}
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {/* Right: Masked White-Label Endpoints & Automation Hooks */}
      <div className="lg:col-span-5">
        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-zinc-700" />
              <CardTitle className="text-base">
                White-Label Cluster Endpoints
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Canonical hostnames and automation webhooks for{" "}
              <strong className="text-zinc-800">{BRAND.name}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {endpoints.map((ep) => (
              <div
                key={ep.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-zinc-500">
                    {ep.label}
                  </p>
                  <p className="truncate font-mono text-xs text-zinc-900">
                    {ep.value}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={async () => {
                    await navigator.clipboard.writeText(ep.value);
                    setCopiedKey(ep.key);
                    setTimeout(() => setCopiedKey(null), 1500);
                  }}
                >
                  {copiedKey === ep.key ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-zinc-500" />
                  )}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
