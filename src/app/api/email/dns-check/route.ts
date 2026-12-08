import { NextResponse } from "next/server";
import dns from "node:dns/promises";
import { z } from "zod";
import { getTenantContext } from "@/lib/tenant";
import { getDomainDnsBundle } from "@/lib/providers/emailAdapter";

const querySchema = z.object({
  domain: z
    .string()
    .trim()
    .min(4)
    .regex(
      /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/,
      "Enter a valid root domain."
    ),
});

async function safeLookupMx(domain: string): Promise<string[]> {
  try {
    const records = await dns.resolveMx(domain);
    return records.map((r) => r.exchange.toLowerCase().replace(/\.$/, ""));
  } catch {
    return [];
  }
}

async function safeLookupTxt(fqdn: string): Promise<string[]> {
  try {
    const records = await dns.resolveTxt(fqdn);
    return records.map((chunks) => chunks.join(""));
  } catch {
    return [];
  }
}

async function safeLookupEdgeRouting(domain: string): Promise<string[]> {
  try {
    const cnames = await dns.resolveCname(domain);
    if (cnames.length > 0) {
      return cnames.map((c) => c.toLowerCase().replace(/\.$/, ""));
    }
  } catch {
    // Fall back to A record check on apex domains
  }

  try {
    const aRecords = await dns.resolve4(domain);
    return aRecords.length > 0 ? ["[apex-a-record-detected]"] : [];
  } catch {
    return [];
  }
}

function extractDkimPublicKeyParam(recordValue: string): string | null {
  const match = recordValue.replace(/\s+/g, "").match(/(?:^|;)p=([A-Za-z0-9+/=]+)/i);
  return match ? match[1] : null;
}

export async function POST(req: Request) {
  const ctx = await getTenantContext();
  if (!ctx.user || !ctx.organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid domain." },
      { status: 400 }
    );
  }

  const domain = parsed.data.domain.toLowerCase();
  const bundle = await getDomainDnsBundle(domain);
  const dkimRecord = bundle.records.find((r) => r.purpose === "DKIM Signature");
  const dkimHost = dkimRecord?.host ?? "dkim._domainkey";

  const [mxValues, rootTxtValues, dkimTxtValues, dmarcTxtValues, edgeTargets] =
    await Promise.all([
      safeLookupMx(domain),
      safeLookupTxt(domain),
      safeLookupTxt(`${dkimHost}.${domain}`),
      safeLookupTxt(`_dmarc.${domain}`),
      safeLookupEdgeRouting(domain),
    ]);

  const results = bundle.records.map((rec) => {
    let status: "verified" | "propagating" | "pending" = "pending";
    let detectedSummary = "No matching record found yet";

    if (rec.purpose === "Edge Routing") {
      if (edgeTargets.includes(rec.value.toLowerCase())) {
        status = "verified";
        detectedSummary = `Points to ${rec.value}`;
      } else if (edgeTargets.length > 0) {
        status = "propagating";
        detectedSummary = "DNS record exists on apex (awaiting edge cutover)";
      }
    } else if (rec.purpose === "Inbound Mail") {
      if (mxValues.includes(rec.value.toLowerCase())) {
        status = "verified";
        detectedSummary = `MX 10 → ${rec.value}`;
      } else if (mxValues.length > 0) {
        status = "propagating";
        detectedSummary = `Current MX: ${mxValues[0]}`;
      }
    } else if (rec.purpose === "SPF Auth") {
      const spf = rootTxtValues.find((t) => t.toLowerCase().startsWith("v=spf1"));
      if (spf && spf.toLowerCase().includes(rec.value.split(" ")[1].toLowerCase())) {
        status = "verified";
        detectedSummary = spf;
      } else if (spf) {
        status = "propagating";
        detectedSummary = spf;
      }
    } else if (rec.purpose === "DKIM Signature") {
      const dkim = dkimTxtValues.find((t) => /^v=DKIM1/i.test(t.trim()));
      if (dkim) {
        const expectedP = extractDkimPublicKeyParam(rec.value);
        const actualP = extractDkimPublicKeyParam(dkim);
        if (!expectedP || expectedP === actualP) {
          status = "verified";
          detectedSummary = `DKIM public key verified (${rec.host})`;
        } else {
          status = "propagating";
          detectedSummary = `DKIM key detected on ${rec.host} (mismatch with expected key)`;
        }
      }
    } else if (rec.purpose === "DMARC Policy") {
      const dmarc = dmarcTxtValues.find((t) =>
        t.toUpperCase().startsWith("V=DMARC1")
      );
      if (dmarc) {
        status = "verified";
        detectedSummary = dmarc;
      }
    }

    return {
      ...rec,
      status,
      detectedSummary,
    };
  });

  return NextResponse.json({
    domain,
    checkedAt: new Date().toISOString(),
    records: results,
  });
}
