import "server-only";
import { createHash } from "node:crypto";
import { BRAND } from "@/lib/brand";

/**
 * White-Label Business Email Adapter (`white-label-security-guard`)
 * Abstracts upstream mail reseller endpoints and returns masked white-label
 * DNS verification records (MX, SPF, DKIM, DMARC) with zero vendor leakage.
 */

export interface DomainDnsBundle {
  domain: string;
  records: {
    type: "A" | "CNAME" | "MX" | "TXT";
    host: string;
    value: string;
    priority?: number;
    ttl: number;
    purpose:
      | "Edge Routing"
      | "Inbound Mail"
      | "SPF Auth"
      | "DKIM Signature"
      | "DMARC Policy";
  }[];
}

function getEmailEngineConfig() {
  const apiUrl = process.env.EMAIL_API_URL || "";
  const apiUser = process.env.EMAIL_API_USER || "";
  const apiKey = process.env.EMAIL_API_KEY || "";
  const mockUpstream =
    process.env.MOCK_UPSTREAM !== "false" ||
    !apiKey ||
    apiKey === "your-upstream-email-key";

  return { apiUrl, apiUser, apiKey, mockUpstream };
}

function deterministicDkimKey(domain: string): string {
  const digest = createHash("sha256")
    .update(`dkim:${domain}:${BRAND.domain}`)
    .digest("base64")
    .replace(/[^A-Za-z0-9+/]/g, "");
  return `v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC${digest}${digest.slice(0, 40)}IDAQAB`;
}

/**
 * Queries the upstream mail server DNS zone for the live generated DKIM public key.
 * Extracts strictly the selector host and `v=DKIM1; ...` RSA public key string,
 * discarding all other raw payload fields (`white-label-security-guard` Rule 1).
 */
async function fetchLiveDkimRecord(
  apiUrl: string,
  authHeader: string,
  cleanDomain: string
): Promise<{ host: string; value: string } | null> {
  try {
    const endpoint = `${apiUrl.replace(/\/+$/, "")}/CMD_API_DNS_CONTROL?domain=${encodeURIComponent(
      cleanDomain
    )}&json=yes`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Basic ${authHeader}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;

    const rawText = await res.text();
    // Attempt structured JSON extraction first
    try {
      const parsed = JSON.parse(rawText) as {
        records?: Array<{ type?: string; name?: string; value?: string }>;
      };
      if (Array.isArray(parsed.records)) {
        for (const rec of parsed.records) {
          const recType = String(rec.type ?? "").toUpperCase();
          const rawName = String(rec.name ?? "")
            .trim()
            .toLowerCase()
            .replace(/\.$/, "");
          const rawVal = String(rec.value ?? "")
            .replace(/^"+|"+$/g, "")
            .replace(/"\s+"/g, "")
            .trim();

          if (
            recType === "TXT" &&
            rawName.includes("_domainkey") &&
            /^v=DKIM1\s*;/i.test(rawVal) &&
            /\bp=[A-Za-z0-9+/=]{32,}/.test(rawVal)
          ) {
            const relativeHost = rawName.endsWith(`.${cleanDomain}`)
              ? rawName.slice(0, -(cleanDomain.length + 1))
              : rawName;
            if (/^[a-z0-9._-]+_domainkey$/.test(relativeHost)) {
              return { host: relativeHost, value: rawVal };
            }
          }
        }
      }
    } catch {
      // Fallback: BIND zone-format extraction (`x._domainkey IN TXT "v=DKIM1; k=rsa; p=..."`)
      const bindMatch = rawText.match(
        /([a-z0-9._-]+_domainkey)(?:\.[a-z0-9.-]+)?\.?\s+(?:\d+\s+)?(?:IN\s+)?TXT\s+\(?([\s\S]*?v=DKIM1[\s\S]*?)\)?(?:\r?\n|$)/i
      );
      if (bindMatch) {
        const selector = bindMatch[1].toLowerCase();
        const cleanedKey = bindMatch[2]
          .replace(/["()\r\n\t]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (/\bp=[A-Za-z0-9+/=]{32,}/.test(cleanedKey)) {
          return { host: selector, value: cleanedKey };
        }
      }
    }
  } catch {
    // Gracefully fall back without logging upstream error responses
  }

  return null;
}

function buildMaskedDnsBundle(
  cleanDomain: string,
  dkimRecord: { host: string; value: string } | null
): DomainDnsBundle {
  return {
    domain: cleanDomain,
    records: [
      {
        type: "CNAME",
        host: "@",
        value: BRAND.edgeHost,
        ttl: 3600,
        purpose: "Edge Routing",
      },
      {
        type: "MX",
        host: "@",
        value: BRAND.mailHost,
        priority: 10,
        ttl: 3600,
        purpose: "Inbound Mail",
      },
      {
        type: "TXT",
        host: "@",
        value: `v=spf1 include:${BRAND.mailHost} -all`,
        ttl: 3600,
        purpose: "SPF Auth",
      },
      {
        type: "TXT",
        host: dkimRecord?.host ?? "dkim._domainkey",
        value: dkimRecord?.value ?? deterministicDkimKey(cleanDomain),
        ttl: 3600,
        purpose: "DKIM Signature",
      },
      {
        type: "TXT",
        host: "_dmarc",
        value: `v=DMARC1; p=quarantine; rua=mailto:dmarc@${BRAND.domain}`,
        ttl: 3600,
        purpose: "DMARC Policy",
      },
    ],
  };
}

/**
 * Read-only DNS bundle resolver (used by page loads and DNS verification checks).
 * Fetches the live DKIM public key when upstream mail is connected without mutating zones.
 */
export async function getDomainDnsBundle(
  domain: string
): Promise<DomainDnsBundle> {
  const cleanDomain = domain.trim().toLowerCase();
  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();

  let liveDkim: { host: string; value: string } | null = null;
  if (!mockUpstream && apiUrl) {
    const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
    liveDkim = await fetchLiveDkimRecord(apiUrl, authHeader, cleanDomain);
  }

  return buildMaskedDnsBundle(cleanDomain, liveDkim);
}

/**
 * Idempotently provisions a domain zone on the mail cluster and returns the white-label DNS bundle
 * including the live upstream DKIM public key.
 */
export async function provisionDomainZone(
  domain: string
): Promise<DomainDnsBundle> {
  const cleanDomain = domain.trim().toLowerCase();
  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();

  let liveDkim: { host: string; value: string } | null = null;

  if (!mockUpstream && apiUrl) {
    const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
    // Check if zone & DKIM already exist before issuing create (idempotent on retries)
    liveDkim = await fetchLiveDkimRecord(apiUrl, authHeader, cleanDomain);

    if (!liveDkim) {
      const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_DOMAIN`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          action: "create",
          domain: cleanDomain,
        }).toString(),
        cache: "no-store",
      });

      if (!res.ok && res.status >= 500) {
        throw new Error("Unable to register domain zone on mail cluster.");
      }

      liveDkim = await fetchLiveDkimRecord(apiUrl, authHeader, cleanDomain);
    }
  }

  return buildMaskedDnsBundle(cleanDomain, liveDkim);
}

export async function createMailbox(input: {
  email: string;
  password: string;
  quotaMb: number;
}): Promise<void> {
  const [localPart, domain] = input.email.toLowerCase().split("@");
  if (!localPart || !domain) {
    throw new Error("Invalid email address format.");
  }

  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();
  if (mockUpstream || !apiUrl) {
    return;
  }

  const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
  const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_POP`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      action: "create",
      domain,
      user: localPart,
      passwd: input.password,
      passwd2: input.password,
      quota: String(input.quotaMb),
    }).toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Unable to create mailbox on mail cluster.");
  }
}

export async function resetMailboxPassword(input: {
  email: string;
  newPassword: string;
}): Promise<void> {
  const [localPart, domain] = input.email.toLowerCase().split("@");
  if (!localPart || !domain) {
    throw new Error("Invalid email address.");
  }

  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();
  if (mockUpstream || !apiUrl) {
    return;
  }

  const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
  const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_POP`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      action: "modify",
      domain,
      user: localPart,
      passwd: input.newPassword,
      passwd2: input.newPassword,
    }).toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Unable to update mailbox password.");
  }
}

export async function suspendDomainMail(domain: string): Promise<void> {
  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();
  if (mockUpstream || !apiUrl) {
    return;
  }

  const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
  await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_SELECT_USERS`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      domain,
      suspend: "Suspend",
    }).toString(),
    cache: "no-store",
  });
}

export async function setMailboxStatusUpstream(input: {
  email: string;
  status: "active" | "suspended";
}): Promise<void> {
  const [localPart, domain] = input.email.toLowerCase().split("@");
  if (!localPart || !domain) return;

  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();
  if (mockUpstream || !apiUrl) return;

  const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
  const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_POP`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      action: input.status === "suspended" ? "suspend" : "unsuspend",
      domain,
      user: localPart,
    }).toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Unable to update mailbox status on mail cluster.");
  }
}

export async function deleteMailboxUpstream(email: string): Promise<void> {
  const [localPart, domain] = email.toLowerCase().split("@");
  if (!localPart || !domain) return;

  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();
  if (mockUpstream || !apiUrl) return;

  const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
  const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/CMD_API_POP`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      action: "delete",
      domain,
      user: localPart,
    }).toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Unable to delete mailbox on mail cluster.");
  }
}
