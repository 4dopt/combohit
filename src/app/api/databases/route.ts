import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { checkPersistentRateLimit } from "@/lib/security/rate-limit";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  findExistingDbByName,
  insertCloudDatabaseRecord,
} from "@/lib/control-plane-store";
import { createIsolatedPostgres } from "@/lib/providers/paasAdapter";

const createDbSchema = z.object({
  dbName: z
    .string()
    .trim()
    .min(3, "Database name must be at least 3 characters.")
    .max(32, "Database name must be under 32 characters.")
    .regex(
      /^[a-z][a-z0-9_]*$/,
      "Use lowercase letters, numbers, and underscores (starting with a letter)."
    ),
  region: z
    .enum(["us-east-1", "eu-central-1", "ap-southeast-1"])
    .optional()
    .default("us-east-1"),
});

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkPersistentRateLimit({
    key: `db:create:${ctx.organization.id}`,
    orgId: ctx.organization.id,
    actions: ["database.provisioned", "database.provision.failed"],
    limit: 8,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  // paas-orchestrator Rule 3: Server-side subscription & quota enforcement
  if (ctx.organization.subscription_status !== "active") {
    return NextResponse.json(
      {
        error:
          "Your organization subscription must be active before provisioning isolated databases.",
      },
      { status: 403 }
    );
  }

  if (ctx.organization.max_databases <= 0) {
    return NextResponse.json(
      {
        error:
          "Isolated PostgreSQL instances require the Scale or Dedicated plan.",
      },
      { status: 403 }
    );
  }

  if (ctx.usage.databasesCount >= ctx.organization.max_databases) {
    return NextResponse.json(
      {
        error: `Database quota reached (${ctx.usage.databasesCount}/${ctx.organization.max_databases}). Upgrade to Dedicated for additional instances.`,
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createDbSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid database name." },
      { status: 400 }
    );
  }

  // paas-orchestrator Rule 1: Idempotent check
  const existing = await findExistingDbByName(
    ctx.organization.id,
    parsed.data.dbName
  );
  if (existing) {
    const {
      encrypted_password: _e,
      upstream_db_id: _u,
      ...safeExisting
    } = existing;
    void _e;
    void _u;
    return NextResponse.json({ database: safeExisting, idempotent: true });
  }

  try {
    const provisioned = await createIsolatedPostgres({
      orgId: ctx.organization.id,
      dbName: parsed.data.dbName,
      region: parsed.data.region,
    });

    const created = await insertCloudDatabaseRecord({
      orgId: ctx.organization.id,
      dbName: parsed.data.dbName,
      upstreamDbId: provisioned.upstreamDbId,
      hostAlias: provisioned.hostAlias,
      port: provisioned.port,
      dbUser: provisioned.dbUser,
      encryptedPassword: provisioned.encryptedPassword,
      region: parsed.data.region,
    });

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "database.provisioned",
      provider: "paas",
      status: "success",
      metadata: {
        db_name: parsed.data.dbName,
        host_alias: provisioned.hostAlias,
      },
    });

    return NextResponse.json({ database: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to provision isolated PostgreSQL instance."
        ),
      },
      { status: 502 }
    );
  }
}
