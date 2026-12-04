import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  deleteMailboxRecord,
  listOrgMailboxes,
  setMailboxStatusRecord,
} from "@/lib/control-plane-store";
import {
  deleteMailboxUpstream,
  setMailboxStatusUpstream,
} from "@/lib/providers/emailAdapter";

const statusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const orgMailboxes = await listOrgMailboxes(ctx.organization.id);
  const target = orgMailboxes.find((m) => m.id === id);
  if (!target) {
    return NextResponse.json({ error: "Mailbox not found." }, { status: 404 });
  }

  try {
    await setMailboxStatusUpstream({
      email: target.email_address,
      status: parsed.data.status,
    });
    const updated = await setMailboxStatusRecord(
      ctx.organization.id,
      id,
      parsed.data.status
    );

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: `mailbox.${parsed.data.status}`,
      provider: "email",
      status: "success",
      metadata: { email_address: target.email_address },
    });

    return NextResponse.json({ mailbox: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to update mailbox status."
        ),
      },
      { status: 500 }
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

  const orgMailboxes = await listOrgMailboxes(ctx.organization.id);
  const target = orgMailboxes.find((m) => m.id === id);
  if (!target) {
    return NextResponse.json({ error: "Mailbox not found." }, { status: 404 });
  }

  try {
    await deleteMailboxUpstream(target.email_address);
    await deleteMailboxRecord(ctx.organization.id, id);

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "mailbox.deleted",
      provider: "email",
      status: "success",
      metadata: { email_address: target.email_address },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to delete mailbox."
        ),
      },
      { status: 500 }
    );
  }
}
