import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Database,
  ExternalLink,
  GitBranch,
  GitCommit,
  Globe,
  Mail,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { getTenantContext } from "@/lib/tenant";
import {
  listAuditLogs,
  listOrgApps,
  listOrgDatabases,
  listOrgMailboxes,
} from "@/lib/control-plane-store";
import { BRAND, PLAN_CATALOG } from "@/lib/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DnsQuickCopyCard } from "@/components/dashboard/dns-quick-copy-card";

function calcPercent(used: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

function formatRelative(iso: string | null): string {
  if (!iso) return "Just now";
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default async function DashboardOverviewPage() {
  const ctx = await getTenantContext();
  const org = ctx.organization!;
  const plan = PLAN_CATALOG[org.plan_tier];

  const [apps, dbs, mailboxes, logs] = await Promise.all([
    listOrgApps(org.id),
    listOrgDatabases(org.id),
    listOrgMailboxes(org.id),
    listAuditLogs(org.id),
  ]);

  return (
    <div className="space-y-6">
      {/* Top Studio Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 mb-1">
            <span>ORG::{org.id.slice(0, 8).toUpperCase()}</span>
            <span>&bull;</span>
            <span>EDGE CLUSTER: {BRAND.edgeHost}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Infrastructure Overview
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/email">
              <Globe className="h-3.5 w-3.5" />
              Verify Domain DNS
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/dashboard/apps?new=1">
              <Zap className="h-3.5 w-3.5 text-teal-400" />
              New Git Deployment
            </Link>
          </Button>
        </div>
      </div>

      {org.subscription_status !== "active" && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-300/80 bg-amber-50/80 px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
              <Sparkles className="h-4 w-4 text-amber-600" />
              <span>Activate Your Subscription to Unlock Live Provisioning</span>
            </div>
            <p className="text-xs text-amber-900/80">
              Your workspace is currently{" "}
              <span className="font-mono font-semibold">
                {org.subscription_status}
              </span>{" "}
              on the {plan.name} tier. Activate in 1 click to provision Git apps,
              isolated PostgreSQL databases, and domain mailboxes.
            </p>
          </div>
          <Button size="sm" asChild>
            <Link href="/dashboard/billing">
              Activate Plan (${plan.monthlyPriceUsd}/mo)
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {/* 4-Column Telemetry & Quota Bento Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Git Deployments
              </span>
              <GitBranch className="h-4 w-4 text-teal-600" />
            </div>
            <div className="flex items-baseline gap-1.5 pt-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-950">
                {apps.length}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                / {org.max_apps} slots
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Progress value={calcPercent(apps.length, org.max_apps)} />
            <Link
              href="/dashboard/apps"
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950"
            >
              Open build pipeline
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Isolated PostgreSQL
              </span>
              <Database className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="flex items-baseline gap-1.5 pt-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-950">
                {dbs.length}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                / {org.max_databases} instances
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Progress value={calcPercent(dbs.length, org.max_databases)} />
            <Link
              href="/dashboard/databases"
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950"
            >
              {org.max_databases === 0
                ? "Unlock on Scale plan"
                : "Inspect credentials"}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/90 shadow-none">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Domain Mailboxes
              </span>
              <Mail className="h-4 w-4 text-sky-600" />
            </div>
            <div className="flex items-baseline gap-1.5 pt-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-950">
                {mailboxes.length}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                / {org.max_mailboxes} seats
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Progress value={calcPercent(mailboxes.length, org.max_mailboxes)} />
            <Link
              href="/dashboard/email"
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950"
            >
              Manage mailboxes
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="border-zinc-900 bg-zinc-950 text-white shadow-none">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                Edge &amp; Mail Health
              </span>
              <ShieldCheck className="h-4 w-4 text-teal-400" />
            </div>
            <div className="flex items-baseline gap-2 pt-1">
              <span className="text-2xl font-semibold font-mono text-white">
                TLS 1.3
              </span>
              <span className="text-xs text-emerald-400 font-mono">
                ● Verified
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[11px] text-zinc-400 font-mono">
            <div className="flex justify-between">
              <span>DB At-Rest:</span>
              <span className="text-zinc-200">AES-256-GCM</span>
            </div>
            <div className="flex justify-between">
              <span>Mail Signing:</span>
              <span className="text-zinc-200">SPF + DKIM + DMARC</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Netlify Production Deploys + Resend Event Stream */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Active Production Deployments */}
        <Card className="lg:col-span-3 border-zinc-200/90 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">
                Production Sites &amp; Services
              </CardTitle>
              <CardDescription className="text-xs">
                Zero-downtime Git builds routed via{" "}
                <code className="font-mono">{BRAND.edgeHost}</code>
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
              <Link href="/dashboard/apps">View All</Link>
            </Button>
          </CardHeader>

          <CardContent>
            {apps.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 p-8 text-center space-y-3">
                <p className="text-sm font-medium text-zinc-800">
                  No production sites deployed yet
                </p>
                <p className="text-xs text-zinc-500">
                  Connect a Git repository to deploy with automatic HTTPS in
                  under 30 seconds.
                </p>
                <Button size="sm" asChild>
                  <Link href="/dashboard/apps?new=1">Deploy Your First Site</Link>
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200/80 rounded-lg border border-zinc-200/90">
                {apps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-zinc-50/70 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <Link
                          href="/dashboard/apps"
                          className="text-sm font-semibold text-zinc-950 hover:underline truncate"
                        >
                          {app.display_name}
                        </Link>
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px] px-1.5 py-0"
                        >
                          {app.git_branch}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-700">
                          {app.custom_domain}
                          <ExternalLink className="h-3 w-3 text-zinc-400" />
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <GitCommit className="h-3 w-3 text-zinc-400" />
                          {app.commit_sha}
                        </span>
                        <span className="truncate max-w-[230px]">
                          {app.commit_message}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-right">
                      <div className="text-[11px] text-zinc-500 font-mono">
                        <div>Published {formatRelative(app.last_deployed_at)}</div>
                        <div className="text-zinc-400">
                          Built in {app.build_duration_sec}s
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live Control-Plane Activity Stream */}
        <Card className="lg:col-span-2 border-zinc-200/90 shadow-none">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-zinc-600" />
                Audit &amp; Event Stream
              </CardTitle>
              <span className="font-mono text-[10px] text-zinc-400 uppercase">
                Sanitized
              </span>
            </div>
            <CardDescription className="text-xs">
              Real-time provisioning, backup, and billing events.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No audit events recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {logs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-2.5 last:border-0 last:pb-0"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                          log.status === "success"
                            ? "text-emerald-600"
                            : "text-red-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-medium text-zinc-900 truncate">
                          {log.action}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {log.provider.toUpperCase()} &bull;{" "}
                          {Object.entries(log.metadata ?? {})
                            .slice(0, 2)
                            .map(([k, v]) => `${k}=${String(v)}`)
                            .join(" ")}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                      {formatRelative(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* White-Label Quick-Copy DNS Setup Card */}
      <DnsQuickCopyCard />
    </div>
  );
}
