import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  deleteCloudAppRecord,
  getDecryptedAppEnvVars,
  getOrgAppRowById,
  updateCloudAppConfigRecord,
} from "@/lib/control-plane-store";
import {
  deleteUpstreamApp,
  updateAppEnvironment,
} from "@/lib/providers/paasAdapter";

const updateAppSchema = z.object({
  buildCommand: z.string().trim().min(1).max(120).default("npm run build"),
  envVars: z.array(
    z.object({
      key: z
        .string()
        .trim()
        .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Use valid ENV_VAR_NAME keys."),
      value: z.string().max(4096),
    })
  ),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const appRow = await getOrgAppRowById(ctx.organization.id, id);
  if (!appRow) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }

  const envMap = await getDecryptedAppEnvVars(ctx.organization.id, id);
  const envVars = Object.entries(envMap).map(([key, value]) => ({
    key,
    value,
  }));

  return NextResponse.json(
    {
      buildCommand: appRow.build_command ?? "npm run build",
      envVars:
        envVars.length > 0 ? envVars : [{ key: "NODE_ENV", value: "production" }],
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`apps:update:${ctx.organization.id}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Wait ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  if (ctx.organization.subscription_status !== "active") {
    return NextResponse.json(
      { error: "Subscription must be active to update runtime configuration." },
      { status: 403 }
    );
  }

  const appRow = await getOrgAppRowById(ctx.organization.id, id);
  if (!appRow) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = updateAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid configuration." },
      { status: 400 }
    );
  }

  const envMap: Record<string, string> = {};
  for (const pair of parsed.data.envVars) {
    envMap[pair.key] = pair.value;
  }

  try {
    await updateAppEnvironment({
      upstreamAppId: appRow.upstream_app_id,
      envVars: envMap,
      buildCommand: parsed.data.buildCommand,
    });

    const updated = await updateCloudAppConfigRecord({
      orgId: ctx.organization.id,
      appId: id,
      buildCommand: parsed.data.buildCommand,
      envMap,
    });

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "app.environment.updated",
      provider: "paas",
      status: "success",
      metadata: {
        app_name: appRow.display_name,
        vars_count: Object.keys(envMap).length,
      },
    });

    return NextResponse.json({ app: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to update environment variables."
        ),
      },
      { status: 502 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const appRow = await getOrgAppRowById(ctx.organization.id, id);
  if (!appRow) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }

  try {
    await deleteUpstreamApp(appRow.upstream_app_id);
    await deleteCloudAppRecord(ctx.organization.id, id);

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "app.deleted",
      provider: "paas",
      status: "success",
      metadata: {
        app_name: appRow.display_name,
        domain: appRow.custom_domain,
      },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to remove application container."
        ),
      },
      { status: 502 }
    );
  }
}
