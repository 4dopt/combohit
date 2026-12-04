import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  getSandboxSession,
  sandboxToOrganization,
  setSandboxSession,
} from "@/lib/local-sandbox";
import {
  ensureSandboxOrgPersisted,
  getSandboxStoreOrgById,
  listOrgApps,
  listOrgDatabases,
  listOrgMailboxes,
} from "@/lib/control-plane-store";
import type { Organization } from "@/types/database";

export interface TenantSessionContext {
  isConfigured: boolean;
  isDemoMode: boolean;
  user: {
    id: string;
    email: string;
  } | null;
  organization: Organization | null;
  usage: {
    appsCount: number;
    databasesCount: number;
    mailboxesCount: number;
  };
}

const DEFAULT_DEMO_ORG_ID = "00000000-0000-4000-8000-000000000001";

export async function getTenantContext(): Promise<TenantSessionContext> {
  const { isConfigured } = getSupabaseConfig();
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

  if (!isConfigured || isDemoMode) {
    const sandbox = await getSandboxSession();
    let activeOrg: Organization | null = null;
    let userEmail = "founder@northstardigital.io";
    let userId = "00000000-0000-4000-8000-000000000000";

    if (sandbox) {
      userEmail = sandbox.email;
      userId = sandbox.userId;
      const fromCookie = sandboxToOrganization(sandbox);
      if (fromCookie) {
        activeOrg = await ensureSandboxOrgPersisted(fromCookie);
      }
    }

    if (!activeOrg) {
      activeOrg = await getSandboxStoreOrgById(DEFAULT_DEMO_ORG_ID);
    }

    const [apps, dbs, mailboxes] = activeOrg
      ? await Promise.all([
          listOrgApps(activeOrg.id),
          listOrgDatabases(activeOrg.id),
          listOrgMailboxes(activeOrg.id),
        ])
      : [[], [], []];

    return {
      isConfigured,
      isDemoMode: true,
      user: {
        id: userId,
        email: userEmail,
      },
      organization: activeOrg,
      usage: {
        appsCount: apps.length,
        databasesCount: dbs.length,
        mailboxesCount: mailboxes.length,
      },
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      isConfigured,
      isDemoMode: false,
      user: null,
      organization: null,
      usage: { appsCount: 0, databasesCount: 0, mailboxesCount: 0 },
    };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<Organization>();

  if (!org) {
    return {
      isConfigured,
      isDemoMode: false,
      user: { id: user.id, email: user.email ?? "" },
      organization: null,
      usage: { appsCount: 0, databasesCount: 0, mailboxesCount: 0 },
    };
  }

  const [appsRes, dbsRes, mailRes] = await Promise.all([
    supabase
      .from("cloud_apps")
      .select("id", { count: "exact", head: true })
      .eq("org_id", org.id),
    supabase
      .from("cloud_databases")
      .select("id", { count: "exact", head: true })
      .eq("org_id", org.id),
    supabase
      .from("cloud_mailboxes")
      .select("id", { count: "exact", head: true })
      .eq("org_id", org.id),
  ]);

  return {
    isConfigured,
    isDemoMode: false,
    user: { id: user.id, email: user.email ?? "" },
    organization: org,
    usage: {
      appsCount: appsRes.count ?? 0,
      databasesCount: dbsRes.count ?? 0,
      mailboxesCount: mailRes.count ?? 0,
    },
  };
}

export async function syncSandboxCookieOrg(updated: Organization) {
  const sandbox = await getSandboxSession();
  if (!sandbox) return;
  await setSandboxSession({
    ...sandbox,
    org: {
      id: updated.id,
      name: updated.name,
      plan_tier: updated.plan_tier,
      subscription_status: updated.subscription_status,
      max_apps: updated.max_apps,
      max_databases: updated.max_databases,
      max_mailboxes: updated.max_mailboxes,
      created_at: updated.created_at,
    },
  });
}
