import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  GitBranch,

  Lock,
  Mail,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { BRAND, PLAN_CATALOG, type PlanTier } from "@/lib/brand";
import { PaperBoatIcon } from "@/components/icons/paper-boat-icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const TIERS: PlanTier[] = ["launch", "scale", "dedicated"];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-semibold tracking-tight"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-teal-400">
                <PaperBoatIcon className="h-4 w-4" />
              </span>
              <span>{BRAND.name}</span>
            </Link>
            <span className="hidden sm:inline-flex rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-500">
              {BRAND.portalHost}
            </span>
          </div>

          <nav className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard">Live Console</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/signup">
                Start Deploying
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section — Resend Dot-Grid + Netlify Build Terminal */}
        <section className="relative overflow-hidden border-b border-zinc-200/80 bg-dot-grid py-20 lg:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                <span>Git-Push Deploys &bull; Isolated Postgres &bull; Domain Mail</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-950 leading-[1.08]">
                Ship web apps, databases, and domain mail from one console.
              </h1>

              <p className="text-base text-zinc-600 leading-relaxed max-w-xl">
                Connect your Git repository for zero-downtime edge builds,
                provision single-tenant PostgreSQL 16 instances encrypted at
                rest, and verify{" "}
                <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-900">
                  @yourdomain.com
                </code>{" "}
                mailboxes in seconds.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" asChild>
                  <Link href="/dashboard">
                    Explore Live Console
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/signup">Create Organization</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-zinc-500 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-teal-600" />
                  ~28s Git Builds
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-zinc-700" />
                  AES-256-GCM Credentials
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  SPF / DKIM / DMARC
                </span>
              </div>
            </div>

            {/* Interactive Console Preview Stack */}
            <div className="lg:col-span-6 space-y-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-200 shadow-xl">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="ml-2 font-mono text-xs text-zinc-400 flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-teal-400" />
                      deploy — main@a84f92c
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                    ● PUBLISHED (29s)
                  </span>
                </div>
                <div className="space-y-1.5 font-mono text-xs leading-relaxed">
                  <p className="text-zinc-500">
                    19:24:02 <span className="text-zinc-300">Cloning github.com/northstar/marketing-site (branch: main)...</span>
                  </p>
                  <p className="text-zinc-500">
                    19:24:08 <span className="text-zinc-300">Restored build cache &bull; Running `npm run build`</span>
                  </p>
                  <p className="text-zinc-500">
                    19:24:26 <span className="text-teal-300">✓ Compiled 18 static &amp; edge routes</span>
                  </p>
                  <p className="text-zinc-500">
                    19:24:31 <span className="text-emerald-400">✓ TLS 1.3 active on https://northstardigital.io → {BRAND.edgeHost}</span>
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                      <Database className="h-3.5 w-3.5 text-indigo-600" />
                      northstar_prod
                    </span>
                    <span className="font-mono text-[10px] text-emerald-600">
                      PG 16.4
                    </span>
                  </div>
                  <p className="truncate rounded bg-zinc-50 border border-zinc-200/80 px-2 py-1 font-mono text-[11px] text-zinc-600">
                    postgresql://pg_ns:••••••••@{BRAND.dbHost}:5432
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-sky-600" />
                      DNS Authentication
                    </span>
                    <span className="font-mono text-[10px] text-emerald-600">
                      VERIFIED
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-600">
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                      MX 10
                    </span>
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                      SPF
                    </span>
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                      DKIM
                    </span>
                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                      DMARC
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Pillars */}
        <section className="mx-auto max-w-6xl px-6 py-16">
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="border-zinc-200/90 shadow-none">
              <CardHeader>
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
                  <GitBranch className="h-4 w-4 text-teal-600" />
                </div>
                <CardTitle className="text-base">
                  Git-Push Deployments
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Push to <code className="font-mono">main</code> for instant
                  containerized builds, atomic rollouts, custom environment
                  variables, and automated Let&apos;s Encrypt TLS on{" "}
                  <code className="font-mono text-zinc-800">
                    {BRAND.edgeHost}
                  </code>
                  .
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-zinc-200/90 shadow-none">
              <CardHeader>
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
                  <Database className="h-4 w-4 text-indigo-600" />
                </div>
                <CardTitle className="text-base">
                  Isolated Managed PostgreSQL
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Dedicated database compute per organization with AES-256-GCM
                  encrypted credentials, on-demand server-side URI reveal, and
                  automated daily snapshots.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-zinc-200/90 shadow-none">
              <CardHeader>
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
                  <Mail className="h-4 w-4 text-sky-600" />
                </div>
                <CardTitle className="text-base">
                  Domain Email &amp; Live DNS Check
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Provision custom mailboxes with per-seat storage quotas,
                  copy-paste DKIM/SPF/DMARC records, live DNS propagation checks,
                  and instant webmail access.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* Pricing */}
        <section className="border-t border-zinc-200/80 bg-[#fafafa] py-16">
          <div className="mx-auto max-w-6xl px-6 space-y-10">
            <div className="text-center space-y-2">
              <Badge variant="outline">Simple Monthly Bundles</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Predictable pricing for every stage
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {TIERS.map((tierKey) => {
                const plan = PLAN_CATALOG[tierKey];
                const highlighted = tierKey === "scale";
                return (
                  <Card
                    key={tierKey}
                    className={
                      highlighted
                        ? "border-zinc-950 ring-1 ring-zinc-950 shadow-sm"
                        : "border-zinc-200/90 shadow-none"
                    }
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">{plan.name}</CardTitle>
                        {highlighted && (
                          <Badge variant="default">Most Popular</Badge>
                        )}
                      </div>
                      <CardDescription className="text-xs">
                        {plan.tagline}
                      </CardDescription>
                      <div className="pt-2">
                        <span className="text-3xl font-semibold tracking-tight">
                          ${plan.monthlyPriceUsd}
                        </span>
                        <span className="text-xs text-zinc-500"> / month</span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ul className="space-y-2 text-xs text-zinc-700">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-teal-600 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                      <Button
                        variant={highlighted ? "default" : "outline"}
                        className="w-full"
                        asChild
                      >
                        <Link href="/signup">Deploy with {plan.name}</Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 px-6 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-zinc-700" />
            <span>
              {BRAND.name} &bull; Multi-Tenant Control Plane (RLS + AES-256-GCM)
            </span>
          </div>
          <span>Support: {BRAND.supportEmail}</span>
        </div>
      </footer>
    </div>
  );
}
