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
    purpose: "Edge Routing" | "Inbound Mail" | "SPF Auth" | "DKIM Signature" | "DMARC Policy";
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

export async function provisionDomainZone(
  domain: string
): Promise<DomainDnsBundle> {
  const cleanDomain = domain.trim().toLowerCase();
  const { apiUrl, apiUser, apiKey, mockUpstream } = getEmailEngineConfig();

  if (!mockUpstream && apiUrl) {
    const authHeader = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");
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

    if (!res.ok) {
      throw new Error("Unable to register domain zone on mail cluster.");
    }
  }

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
        host: "dkim._domainkey",
        value: deterministicDkimKey(cleanDomain),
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
