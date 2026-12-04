import { NextResponse } from "next/server";
import { getTenantContext } from "@/lib/tenant";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  deleteCloudDatabaseRecord,
  getOrgDatabaseRowForReveal,
} from "@/lib/control-plane-store";
import { deleteUpstreamPostgres } from "@/lib/providers/paasAdapter";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbRow = await getOrgDatabaseRowForReveal(ctx.organization.id, id);
  if (!dbRow) {
    return NextResponse.json({ error: "Database not found." }, { status: 404 });
  }

  try {
    await deleteUpstreamPostgres(dbRow.upstream_db_id);
    await deleteCloudDatabaseRecord(ctx.organization.id, id);

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "database.deleted",
      provider: "paas",
      status: "success",
      metadata: {
        db_name: dbRow.db_name,
        host_alias: dbRow.host_alias,
      },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to decommission isolated database."
        ),
      },
      { status: 502 }
    );
  }
}
