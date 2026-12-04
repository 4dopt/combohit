import { Suspense } from "react";
import { getTenantContext } from "@/lib/tenant";
import { listOrgApps } from "@/lib/control-plane-store";
import { BRAND } from "@/lib/brand";
import { AppsClient } from "./apps-client";

export default async function AppsPage() {
  const ctx = await getTenantContext();
  const org = ctx.organization!;
  const apps = await listOrgApps(org.id);

  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono text-xs text-zinc-500 mb-1">
          CONTINUOUS DEPLOYMENT &bull; {BRAND.edgeHost}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Git-Push Web Deployments
        </h1>
        <p className="text-sm text-zinc-500">
          Isolated container builds triggered automatically on Git push, fronted
          by managed TLS 1.3 edge routing.
        </p>
      </div>

      <Suspense fallback={null}>
        <AppsClient initialApps={apps} organization={org} />
      </Suspense>
    </div>
  );
}
