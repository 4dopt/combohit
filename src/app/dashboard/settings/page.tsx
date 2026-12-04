import { getTenantContext } from "@/lib/tenant";
import { BRAND } from "@/lib/brand";
import { SettingsClient } from "./settings-client";

export default async function WorkspaceSettingsPage() {
  const ctx = await getTenantContext();

  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono text-xs text-zinc-500 mb-1">
          WORKSPACE CONFIGURATION &bull; {BRAND.portalHost}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Workspace Settings
        </h1>
        <p className="text-sm text-zinc-500">
          Manage organization identity, incident &amp; billing notification
          routing, and white-label cluster endpoints.
        </p>
      </div>

      <SettingsClient
        organization={ctx.organization!}
        ownerEmail={ctx.user?.email ?? ""}
      />
    </div>
  );
}
