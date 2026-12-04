/**
 * White-Label Brand Configuration
 * Never expose upstream vendor names (Hetzner, Dokploy, Coolify, MXroute, DirectAdmin, etc.)
 * anywhere in client-facing strings, hostnames, or error messages.
 */

export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "ApexCloud",
  domain: process.env.NEXT_PUBLIC_BRAND_DOMAIN || "yourcloudbrand.com",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  get portalHost() {
    return `app.${this.domain}`;
  },
  get edgeHost() {
    return `edge.${this.domain}`;
  },
  get dbHost() {
    return `db.${this.domain}`;
  },
  get mailHost() {
    return `mail.${this.domain}`;
  },
  get webmailUrl() {
    return `https://webmail.${this.domain}`;
  },
  get supportEmail() {
    return `support@${this.domain}`;
  },
} as const;

export type PlanTier = "launch" | "scale" | "dedicated";

export const PLAN_CATALOG: Record<
  PlanTier,
  {
    name: string;
    tagline: string;
    monthlyPriceUsd: number;
    maxApps: number;
    maxDatabases: number;
    maxMailboxes: number;
    features: string[];
  }
> = {
  launch: {
    name: "Launch",
    tagline: "Essential Git-push web hosting & custom domain email.",
    monthlyPriceUsd: 29,
    maxApps: 1,
    maxDatabases: 0,
    maxMailboxes: 5,
    features: [
      "1 Git-Push Web Application",
      "Automatic SSL & Global Edge Routing",
      "5 Custom Domain Mailboxes (2 GB each)",
      "Managed DNS Configuration Wizard",
    ],
  },
  scale: {
    name: "Scale",
    tagline: "Full-stack production apps with isolated PostgreSQL.",
    monthlyPriceUsd: 79,
    maxApps: 3,
    maxDatabases: 2,
    maxMailboxes: 25,
    features: [
      "Up to 3 Git-Push Web Applications",
      "2 Isolated Managed PostgreSQL Databases",
      "Automated Daily Encrypted Backups",
      "25 Custom Domain Mailboxes (5 GB each)",
    ],
  },
  dedicated: {
    name: "Dedicated",
    tagline: "High-throughput agency & enterprise workload isolation.",
    monthlyPriceUsd: 199,
    maxApps: 10,
    maxDatabases: 5,
    maxMailboxes: 100,
    features: [
      "Up to 10 Git-Push Web Applications",
      "5 Isolated Managed PostgreSQL Databases",
      "Point-in-Time Recovery & Priority Compute",
      "100 Custom Domain Mailboxes (10 GB each)",
    ],
  },
};
