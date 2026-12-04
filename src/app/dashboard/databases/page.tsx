import { getTenantContext } from "@/lib/tenant";
import { listOrgDatabases } from "@/lib/control-plane-store";
import { BRAND } from "@/lib/brand";
import { DatabasesClient } from "./databases-client";

export default async function DatabasesPage() {
  const ctx = await getTenantContext();
  const org = ctx.organization!;
  const databases = await listOrgDatabases(org.id);

  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono text-xs text-zinc-500 mb-1">
          ISOLATED DATA PLANE &bull; {BRAND.dbHost}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Managed PostgreSQL Databases
        </h1>
        <p className="text-sm text-zinc-500">
          Dedicated single-tenant PostgreSQL 16 instances with TLS 1.3
          connections, daily backups, and zero plaintext password exposure.
        </p>
      </div>

      <DatabasesClient initialDatabases={databases} organization={org} />
    </div>
  );
}
