import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CreditCard,

  LogOut,
  Plus,
  Radio,
} from "lucide-react";
import { getTenantContext } from "@/lib/tenant";
import { logoutAction } from "@/app/actions/auth";
import { BRAND, PLAN_CATALOG } from "@/lib/brand";
import { PaperBoatIcon } from "@/components/icons/paper-boat-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";

function statusDotColor(status: string) {
  switch (status) {
    case "active":
      return "bg-emerald-500";
    case "past_due":
      return "bg-amber-500";
    case "canceled":
      return "bg-red-500";
    default:
      return "bg-zinc-400";
  }
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getTenantContext();

  if (ctx.isConfigured && !ctx.isDemoMode) {
    if (!ctx.user) {
      redirect("/login");
    }
    if (!ctx.organization) {
      redirect("/onboarding");
    }
  }

  const org = ctx.organization!;
  const plan = PLAN_CATALOG[org.plan_tier];
  const initials = org.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const superAdminList = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isSuperAdmin =
    ctx.isDemoMode ||
    (Boolean(ctx.user?.email) &&
      superAdminList.includes(ctx.user!.email.toLowerCase()));

  return (
    <div className="min-h-screen bg-[#fafafa] flex">
      {/* Left Rail — Netlify + Resend Studio Aesthetic */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-zinc-200/90 md:bg-white select-none">
        <div className="flex h-14 items-center justify-between border-b border-zinc-200/80 px-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-950"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-teal-400 shadow-2xs">
              <PaperBoatIcon className="h-4 w-4" />
            </span>
            <span>{BRAND.name}</span>
          </Link>
          <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500">
            v2.4
          </span>
        </div>

        {/* Organization Switcher Card */}
        <div className="border-b border-zinc-200/80 p-3">
          <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200/90 bg-zinc-50/70 px-2.5 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 font-mono text-[11px] font-semibold text-white">
              {initials || "WS"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-950">
                {org.name}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${statusDotColor(
                    org.subscription_status
                  )}`}
                />
                <span className="capitalize">{plan.name} Tier</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <SidebarNav
            showAdminLink={isSuperAdmin}
            counts={{
              apps: ctx.usage.appsCount,
              dbs: ctx.usage.databasesCount,
              mailboxes: ctx.usage.mailboxesCount,
            }}
          />
        </div>

        {/* Edge Status + Account Footer */}
        <div className="border-t border-zinc-200/80 p-3.5 space-y-3">
          <div className="flex items-center justify-between rounded-md border border-emerald-200/70 bg-emerald-50/50 px-2.5 py-1.5 text-[11px] text-emerald-800">
            <span className="flex items-center gap-1.5 font-medium">
              <Radio className="h-3 w-3 text-emerald-600" />
              All Edge Nodes Live
            </span>
            <span className="font-mono text-[10px] text-emerald-700">99.99%</span>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-800">
                {ctx.user?.email}
              </p>
              <p className="font-mono text-[10px] text-zinc-400">
                ID: {org.id.slice(0, 8)}
              </p>
            </div>
            <form action={logoutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                title="Sign out"
                className="h-7 w-7 text-zinc-500 hover:text-zinc-950"
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Studio Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Command Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-white/85 px-6 backdrop-blur-md">
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <span className="font-medium text-zinc-500 hidden sm:inline">
              {BRAND.portalHost}
            </span>
            <span className="text-zinc-300 hidden sm:inline">/</span>
            <span className="truncate font-semibold text-zinc-950 text-sm">
              {org.name}
            </span>
            <Badge
              variant={
                org.subscription_status === "active"
                  ? "success"
                  : org.subscription_status === "past_due"
                  ? "warning"
                  : "secondary"
              }
              className="capitalize"
            >
              {plan.name} &bull; {org.subscription_status.replace("_", " ")}
            </Badge>
            {ctx.isDemoMode && (
              <Badge
                variant="outline"
                className="hidden lg:inline-flex font-mono text-[10px] text-zinc-500"
              >
                SANDBOX ACTIVE
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
              <Link href="/dashboard/billing">
                <CreditCard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Billing &amp; Quotas</span>
              </Link>
            </Button>
            <Button size="sm" className="h-8 text-xs" asChild>
              <Link href="/dashboard/apps?new=1">
                <Plus className="h-3.5 w-3.5" />
                <span>Deploy Site</span>
              </Link>
            </Button>
          </div>
        </header>

        {/* Mobile Quick Nav */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-b border-zinc-200 bg-white px-4 py-2 text-xs">
          <Link href="/dashboard" className="px-2.5 py-1 rounded-md font-medium text-zinc-700 hover:bg-zinc-100">
            Overview
          </Link>
          <Link href="/dashboard/apps" className="px-2.5 py-1 rounded-md font-medium text-zinc-700 hover:bg-zinc-100">
            Deployments
          </Link>
          <Link href="/dashboard/databases" className="px-2.5 py-1 rounded-md font-medium text-zinc-700 hover:bg-zinc-100">
            Databases
          </Link>
          <Link href="/dashboard/email" className="px-2.5 py-1 rounded-md font-medium text-zinc-700 hover:bg-zinc-100">
            Email &amp; DNS
          </Link>
          <Link href="/dashboard/billing" className="px-2.5 py-1 rounded-md font-medium text-zinc-700 hover:bg-zinc-100">
            Billing
          </Link>
        </div>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
