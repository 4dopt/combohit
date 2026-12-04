import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import {
  appendAuditLog,
  listOverdueGracePeriodOrgs,
  markOrgWorkloadsSuspended,
} from "@/lib/control-plane-store";
import { suspendOrgResources } from "@/lib/providers/paasAdapter";
import { suspendDomainMail } from "@/lib/providers/emailAdapter";
import { sendTransactionalAlert } from "@/lib/notifications";
import { BRAND } from "@/lib/brand";

function verifyCronBearer(authHeader: string | null): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) {
    // Allow local dev inspection only outside production when CRON_SECRET is unset
    return process.env.NODE_ENV !== "production";
  }
  if (!authHeader?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(authHeader.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

async function runGraceEnforcement(req: Request) {
  if (!verifyCronBearer(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized cron caller." }, { status: 401 });
  }

  const overdueEntries = await listOverdueGracePeriodOrgs(7);
  let suspendedOrgs = 0;

  for (const entry of overdueEntries) {
    const hasRunningResources =
      entry.upstreamAppIds.length > 0 ||
      entry.upstreamDbIds.length > 0 ||
      entry.domains.length > 0;

    if (hasRunningResources) {
      await suspendOrgResources(entry.upstreamAppIds, entry.upstreamDbIds);
      for (const domain of entry.domains) {
        await suspendDomainMail(domain);
      }
      await markOrgWorkloadsSuspended(entry.org.id);
      suspendedOrgs += 1;

      if (entry.org.billing_email) {
        await sendTransactionalAlert({
          orgId: entry.org.id,
          orgName: entry.org.name,
          toEmail: entry.org.billing_email,
          template: "grace_period_suspended",
        });
      }

      await appendAuditLog({
        orgId: entry.org.id,
        action: "grace_period.containers_suspended",
        provider: "stripe",
        status: "success",
        metadata: {
          apps_paused: entry.upstreamAppIds.length,
          dbs_paused: entry.upstreamDbIds.length,
          domains_paused: entry.domains.length,
        },
      });
    }
  }

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    overdueOrganizationsFound: overdueEntries.length,
    organizationsSuspended: suspendedOrgs,
    policy: `Non-destructive container pause after 7-day past_due window (${BRAND.name})`,
  });
}

export async function GET(req: Request) {
  return runGraceEnforcement(req);
}

export async function POST(req: Request) {
  return runGraceEnforcement(req);
}
