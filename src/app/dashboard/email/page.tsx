import { getTenantContext } from "@/lib/tenant";
import { listOrgApps, listOrgMailboxes } from "@/lib/control-plane-store";
import { provisionDomainZone } from "@/lib/providers/emailAdapter";
import { BRAND } from "@/lib/brand";
import { EmailClient } from "./email-client";

export default async function EmailPage() {
  const ctx = await getTenantContext();
  const org = ctx.organization!;
  const [mailboxes, apps] = await Promise.all([
    listOrgMailboxes(org.id),
    listOrgApps(org.id),
  ]);

  const defaultDomain =
    mailboxes[0]?.domain ?? apps[0]?.custom_domain ?? "northstardigital.io";
  const dnsBundle = await provisionDomainZone(defaultDomain);
  const initialDnsRecords = dnsBundle.records.map((r) => ({
    ...r,
    status: (mailboxes.length > 0 ? "verified" : "pending") as
      | "verified"
      | "pending",
    detectedSummary:
      mailboxes.length > 0 ? "Verified active zone" : "Pending DNS cutover",
  }));

  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono text-xs text-zinc-500 mb-1">
          DOMAIN MAIL &amp; DELIVERABILITY &bull; {BRAND.mailHost}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
          Domains, DNS &amp; Business Email
        </h1>
        <p className="text-sm text-zinc-500">
          Authenticate your custom domain with SPF, DKIM, and DMARC, verify live
          DNS propagation, and manage team mailboxes.
        </p>
      </div>

      <EmailClient
        initialMailboxes={mailboxes}
        defaultDomain={defaultDomain}
        initialDnsRecords={initialDnsRecords}
        organization={org}
      />
    </div>
  );
}
