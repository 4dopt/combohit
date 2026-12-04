import "server-only";
import { cookies } from "next/headers";
import type { Organization, PlanTier, SubscriptionStatus } from "@/types/database";

const SANDBOX_COOKIE = "portal_sandbox_session";

export interface SandboxSession {
  userId: string;
  email: string;
  org: {
    id: string;
    name: string;
    plan_tier: PlanTier;
    subscription_status: SubscriptionStatus;
    max_apps: number;
    max_databases: number;
    max_mailboxes: number;
    created_at: string;
  } | null;
}

export async function getSandboxSession(): Promise<SandboxSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SANDBOX_COOKIE)?.value;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as SandboxSession;
    if (!parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setSandboxSession(session: SandboxSession) {
  const cookieStore = await cookies();
  const encoded = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url"
  );
  cookieStore.set(SANDBOX_COOKIE, encoded, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSandboxSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SANDBOX_COOKIE);
}

export function sandboxToOrganization(
  session: SandboxSession
): Organization | null {
  if (!session.org) return null;
  return {
    id: session.org.id,
    owner_id: session.userId,
    name: session.org.name,
    stripe_customer_id: null,
    stripe_subscription_id: null,
    plan_tier: session.org.plan_tier,
    subscription_status: session.org.subscription_status,
    max_apps: session.org.max_apps,
    max_databases: session.org.max_databases,
    max_mailboxes: session.org.max_mailboxes,
    created_at: session.org.created_at,
  };
}
