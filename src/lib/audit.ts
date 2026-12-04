import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { sanitizeAuditMetadata } from "@/lib/security/sanitize";

export async function recordProvisioningLog(params: {
  orgId?: string | null;
  action: string;
  provider: "stripe" | "paas" | "email" | "auth" | "admin";
  status: "success" | "error";
  metadata?: Record<string, unknown>;
}) {
  const adminClient = createServiceRoleClient();
  if (!adminClient) {
    return;
  }

  const safeMetadata = params.metadata
    ? sanitizeAuditMetadata(params.metadata)
    : {};

  await adminClient.from("provisioning_logs").insert({
    org_id: params.orgId ?? null,
    action: params.action,
    provider: params.provider,
    status: params.status,
    metadata: safeMetadata,
  });
}
