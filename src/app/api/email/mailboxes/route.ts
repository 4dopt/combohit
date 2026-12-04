import { NextResponse } from "next/server";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { maskWhiteLabelMessage } from "@/lib/security/sanitize";
import {
  appendAuditLog,
  insertMailboxRecord,
} from "@/lib/control-plane-store";
import {
  createMailbox,
  provisionDomainZone,
  resetMailboxPassword,
} from "@/lib/providers/emailAdapter";

const createMailboxSchema = z.object({
  localPart: z
    .string()
    .trim()
    .min(1, "Enter a mailbox username.")
    .max(48)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "Mailbox username can only contain letters, numbers, dots, hyphens, and underscores."
    ),
  domain: z
    .string()
    .trim()
    .min(4, "Enter a valid domain.")
    .regex(
      /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/,
      "Enter a valid domain (e.g. yourcompany.com)."
    ),
  password: z
    .string()
    .min(10, "Mailbox password must be at least 10 characters.")
    .max(128),
  quotaMb: z.number().int().min(512).max(20480).default(2048),
});

const resetSchema = z.object({
  emailAddress: z.string().trim().email(),
  newPassword: z
    .string()
    .min(10, "New password must be at least 10 characters.")
    .max(128),
});

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`mail:create:${ctx.organization.id}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  if (ctx.organization.subscription_status !== "active") {
    return NextResponse.json(
      { error: "Activate your subscription plan to create domain mailboxes." },
      { status: 403 }
    );
  }

  if (ctx.usage.mailboxesCount >= ctx.organization.max_mailboxes) {
    return NextResponse.json(
      {
        error: `Mailbox quota reached (${ctx.usage.mailboxesCount}/${ctx.organization.max_mailboxes}). Upgrade your plan for more mailboxes.`,
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createMailboxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid mailbox settings." },
      { status: 400 }
    );
  }

  const emailAddress = `${parsed.data.localPart.toLowerCase()}@${parsed.data.domain.toLowerCase()}`;

  try {
    await provisionDomainZone(parsed.data.domain);
    await createMailbox({
      email: emailAddress,
      password: parsed.data.password,
      quotaMb: parsed.data.quotaMb,
    });

    const created = await insertMailboxRecord({
      orgId: ctx.organization.id,
      domain: parsed.data.domain,
      emailAddress,
      quotaMb: parsed.data.quotaMb,
    });

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "mailbox.created",
      provider: "email",
      status: "success",
      metadata: {
        email_address: emailAddress,
        quota_mb: parsed.data.quotaMb,
      },
    });

    return NextResponse.json({ mailbox: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to provision mailbox."
        ),
      },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password reset input." },
      { status: 400 }
    );
  }

  try {
    await resetMailboxPassword({
      email: parsed.data.emailAddress,
      newPassword: parsed.data.newPassword,
    });

    await appendAuditLog({
      orgId: ctx.organization.id,
      action: "mailbox.password_reset",
      provider: "email",
      status: "success",
      metadata: { email_address: parsed.data.emailAddress },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: maskWhiteLabelMessage(
          err instanceof Error ? err.message : null,
          "Unable to reset mailbox password."
        ),
      },
      { status: 500 }
    );
  }
}
