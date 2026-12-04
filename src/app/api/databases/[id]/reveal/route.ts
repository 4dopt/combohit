import { NextResponse } from "next/server";
import { getTenantContext } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { decryptSecret } from "@/lib/security/crypto";
import {
  appendAuditLog,
  getOrgDatabaseRowForReveal,
} from "@/lib/control-plane-store";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();

  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`db:reveal:${ctx.organization.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many credential reveal requests. Wait ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const dbRow = await getOrgDatabaseRowForReveal(ctx.organization.id, id);
  if (!dbRow) {
    return NextResponse.json({ error: "Database not found." }, { status: 404 });
  }

  try {
    const plaintextPassword = decryptSecret(dbRow.encrypted_password);
    const connectionUri = `postgresql://${dbRow.db_user}:${plaintextPassword}@${dbRow.host_alias}:${dbRow.port}/${dbRow.db_name}?sslmode=require`;

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "database.credentials.revealed",
      provider: "paas",
      status: "success",
      metadata: { db_name: dbRow.db_name },
    });

    return NextResponse.json(
      {
        password: plaintextPassword,
        connectionUri,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to decrypt database credential." },
      { status: 500 }
    );
  }
}
