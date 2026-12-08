import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { PaperBoatIcon } from "@/components/icons/paper-boat-icon";
import { getTenantContext } from "@/lib/tenant";
import {
  listAllOrganizationsForAdmin,
  listAuditLogs,
} from "@/lib/control-plane-store";
import { BRAND } from "@/lib/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminClient } from "./admin-client";

export default async function AdminConsolePage() {
  const ctx = await getTenantContext();

  const superAdminList = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAuthorized =
    ctx.isDemoMode ||
    (Boolean(ctx.user?.email) &&
      superAdminList.includes(ctx.user!.email.toLowerCase()));

  if (!isAuthorized) {
    redirect("/dashboard");
  }

  const [organizations, logs] = await Promise.all([
    listAllOrganizationsForAdmin(),
    listAuditLogs(),
  ]);

  return (
    <div className="min-h-screen bg-[#fafafa]">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-amber-400">
              <PaperBoatIcon className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-zinc-950">
              {BRAND.name} Internal Operations
            </span>
            <Badge variant="warning" className="gap-1">
              <ShieldAlert className="h-3 w-3" />
              Super-Admin
            </Badge>
          </div>

          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-3.5 w-3.5" />
              Client Console
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Agency Super-Admin Console
          </h1>
          <p className="text-sm text-zinc-500">
            Onboard retainer clients directly, override workspace lifecycle
            states, and inspect sanitized provisioning logs.
          </p>
        </div>

        <AdminClient
          initialOrganizations={organizations}
          initialLogs={logs}
        />
      </main>
    </div>
  );
}
