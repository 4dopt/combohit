import { NextResponse } from "next/server";
import { getTenantContext } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  getOrgAppRowById,
  markAppRedeployed,
} from "@/lib/control-plane-store";
import { triggerDeploy } from "@/lib/providers/paasAdapter";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();

  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`apps:deploy:${ctx.organization.id}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Please wait ${rl.retryAfterSec}s before triggering another build.` },
      { status: 429 }
    );
  }

  if (ctx.organization.subscription_status !== "active") {
    return NextResponse.json(
      { error: "Subscription must be active to trigger deployments." },
      { status: 403 }
    );
  }

  const appRow = await getOrgAppRowById(ctx.organization.id, id);
  if (!appRow) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }

  try {
    await triggerDeploy(appRow.upstream_app_id);
    await markAppRedeployed(ctx.organization.id, appRow.id);

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "app.redeploy.triggered",
      provider: "paas",
      status: "success",
      metadata: {
        app_name: appRow.display_name,
        domain: appRow.custom_domain,
      },
    });

    return NextResponse.json({
      ok: true,
      deployedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to trigger build pipeline."
        ),
      },
      { status: 502 }
    );
  }
}
