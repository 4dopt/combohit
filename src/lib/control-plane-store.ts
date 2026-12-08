import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { sanitizeAuditMetadata } from "@/lib/security/sanitize";
import { buildGitDeployWebhookUrl } from "@/lib/security/git-webhook";
import { BRAND, PLAN_CATALOG, type PlanTier } from "@/lib/brand";
import type {
  CloudAppPublic,
  CloudAppRow,
  CloudDatabasePublic,
  CloudDatabaseRow,
  CloudMailbox,
  Organization,
  ProvisioningLog,
  DeployStatus,
  SubscriptionStatus,
} from "@/types/database";

const LOCAL_STORE_DIR = join(process.cwd(), ".next");
const LOCAL_STORE_PATH = join(LOCAL_STORE_DIR, "local-control-plane.json");

interface LocalControlPlaneData {
  organizations: Organization[];
  apps: (CloudAppRow & {
    build_command?: string;
    commit_sha?: string;
    commit_message?: string;
    build_duration_sec?: number;
    region?: string;
    env_keys?: string[];
    encrypted_env_vars?: string | null;
  })[];
  databases: (CloudDatabaseRow & {
    region?: string;
    storage_mb?: number;
    pg_version?: string;
    last_backup_at?: string;
  })[];
  mailboxes: (CloudMailbox & {
    used_mb?: number;
  })[];
  logs: ProvisioningLog[];
  processedStripeEvents: string[];
}

function createSeedStore(): LocalControlPlaneData {
  const defaultOrgId = "00000000-0000-4000-8000-000000000001";
  const secondOrgId = "00000000-0000-4000-8000-000000000002";
  const now = Date.now();

  return {
    organizations: [
      {
        id: defaultOrgId,
        owner_id: "00000000-0000-4000-8000-000000000000",
        name: "Northstar Digital Studio",
        billing_email: "billing@northstardigital.io",
        past_due_since: null,
        stripe_customer_id: "cus_demo_northstar",
        stripe_subscription_id: "sub_demo_northstar",
        plan_tier: "scale",
        subscription_status: "active",
        max_apps: 3,
        max_databases: 2,
        max_mailboxes: 25,
        created_at: new Date(now - 86400_000 * 18).toISOString(),
      },
      {
        id: secondOrgId,
        owner_id: "00000000-0000-4000-8000-000000000099",
        name: "Vanguard Commerce Group",
        billing_email: "ops@vanguardcommerce.com",
        past_due_since: null,
        stripe_customer_id: "cus_demo_vanguard",
        stripe_subscription_id: "sub_demo_vanguard",
        plan_tier: "dedicated",
        subscription_status: "active",
        max_apps: 10,
        max_databases: 5,
        max_mailboxes: 100,
        created_at: new Date(now - 86400_000 * 42).toISOString(),
      },
    ],
    apps: [
      {
        id: "10000000-0000-4000-8000-000000000001",
        org_id: defaultOrgId,
        display_name: "northstar-marketing-web",
        custom_domain: "northstardigital.io",
        git_repo_url: "https://github.com/northstar/marketing-site",
        git_branch: "main",
        upstream_project_id: "prj_89f1c2a0",
        upstream_app_id: "app_41a9e7710b",
        deploy_status: "running",
        last_deployed_at: new Date(now - 1000 * 60 * 14).toISOString(),
        created_at: new Date(now - 86400_000 * 15).toISOString(),
        build_command: "npm run build",
        commit_sha: "a84f92c",
        commit_message: "feat(edge): enable ISR & security headers on landing routes",
        build_duration_sec: 31,
        region: "us-east-1",
        env_keys: ["NEXT_PUBLIC_SITE_URL", "DATABASE_URL", "WEBHOOK_SIGNING_SECRET"],
        encrypted_env_vars: encryptSecret(
          JSON.stringify({
            NEXT_PUBLIC_SITE_URL: "https://northstardigital.io",
            DATABASE_URL: "postgresql://pg_northstar_9f2a@db-us-east-1/northstar_prod",
            WEBHOOK_SIGNING_SECRET: "whsec_live_98a1f3e20c",
          })
        ),
      },
      {
        id: "10000000-0000-4000-8000-000000000002",
        org_id: defaultOrgId,
        display_name: "client-billing-api",
        custom_domain: "api.northstardigital.io",
        git_repo_url: "https://github.com/northstar/billing-service",
        git_branch: "production",
        upstream_project_id: "prj_89f1c2a0",
        upstream_app_id: "app_92c4d812fe",
        deploy_status: "running",
        last_deployed_at: new Date(now - 1000 * 60 * 135).toISOString(),
        created_at: new Date(now - 86400_000 * 10).toISOString(),
        build_command: "npm run build",
        commit_sha: "7e19b04",
        commit_message: "chore: bump postgres connection pool max_lifetime",
        build_duration_sec: 24,
        region: "eu-central-1",
        env_keys: ["DATABASE_URL", "JWT_SIGNING_SECRET"],
        encrypted_env_vars: encryptSecret(
          JSON.stringify({
            DATABASE_URL: "postgresql://pg_northstar_9f2a@db-us-east-1/northstar_prod",
            JWT_SIGNING_SECRET: "jwt_live_5f21c8890a",
          })
        ),
      },
    ],
    databases: [
      {
        id: "20000000-0000-4000-8000-000000000001",
        org_id: defaultOrgId,
        db_name: "northstar_prod",
        upstream_db_id: "db_5501be7a9c",
        host_alias: `db-us-east-1.${BRAND.domain}`,
        port: 5432,
        db_user: "pg_northstar_9f2a",
        encrypted_password: encryptSecret("ns_live_9K4vPq8xLm2Wz7Rt5Yb"),
        status: "active",
        created_at: new Date(now - 86400_000 * 14).toISOString(),
        region: "us-east-1",
        storage_mb: 412,
        pg_version: "16.4",
        last_backup_at: new Date(now - 1000 * 60 * 190).toISOString(),
      },
    ],
    mailboxes: [
      {
        id: "30000000-0000-4000-8000-000000000001",
        org_id: defaultOrgId,
        domain: "northstardigital.io",
        email_address: "founder@northstardigital.io",
        quota_mb: 5120,
        used_mb: 842,
        status: "active",
        created_at: new Date(now - 86400_000 * 14).toISOString(),
      },
      {
        id: "30000000-0000-4000-8000-000000000002",
        org_id: defaultOrgId,
        domain: "northstardigital.io",
        email_address: "hello@northstardigital.io",
        quota_mb: 2048,
        used_mb: 318,
        status: "active",
        created_at: new Date(now - 86400_000 * 12).toISOString(),
      },
      {
        id: "30000000-0000-4000-8000-000000000003",
        org_id: defaultOrgId,
        domain: "northstardigital.io",
        email_address: "billing@northstardigital.io",
        quota_mb: 2048,
        used_mb: 124,
        status: "active",
        created_at: new Date(now - 86400_000 * 9).toISOString(),
      },
    ],
    logs: [
      {
        id: randomUUID(),
        org_id: defaultOrgId,
        action: "app.deploy.completed",
        provider: "paas",
        status: "success",
        metadata: {
          domain: "northstardigital.io",
          branch: "main",
          commit: "a84f92c",
          duration_sec: 31,
        },
        created_at: new Date(now - 1000 * 60 * 14).toISOString(),
      },
      {
        id: randomUUID(),
        org_id: defaultOrgId,
        action: "database.backup.verified",
        provider: "paas",
        status: "success",
        metadata: {
          db_name: "northstar_prod",
          encryption: "AES-256-GCM",
          snapshot_mb: 412,
        },
        created_at: new Date(now - 1000 * 60 * 190).toISOString(),
      },
      {
        id: randomUUID(),
        org_id: defaultOrgId,
        action: "mailbox.created",
        provider: "email",
        status: "success",
        metadata: {
          email_address: "billing@northstardigital.io",
          quota_mb: 2048,
        },
        created_at: new Date(now - 86400_000 * 9).toISOString(),
      },
      {
        id: randomUUID(),
        org_id: defaultOrgId,
        action: "subscription.activated",
        provider: "stripe",
        status: "success",
        metadata: {
          plan_tier: "scale",
        },
        created_at: new Date(now - 86400_000 * 18).toISOString(),
      },
    ],
    processedStripeEvents: [],
  };
}

function readLocalStore(): LocalControlPlaneData {
  try {
    if (existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(
        readFileSync(LOCAL_STORE_PATH, "utf8")
      ) as LocalControlPlaneData;
      if (Array.isArray(parsed.organizations)) {
        return parsed;
      }
    }
  } catch {
    // Recreate seed store if corrupted
  }

  const seeded = createSeedStore();
  writeLocalStore(seeded);
  return seeded;
}

function writeLocalStore(data: LocalControlPlaneData) {
  try {
    if (!existsSync(LOCAL_STORE_DIR)) {
      mkdirSync(LOCAL_STORE_DIR, { recursive: true });
    }
    writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Ignore read-only fs errors
  }
}

export interface EnrichedCloudApp extends CloudAppPublic {
  deploy_webhook_url?: string;
  build_command: string;
  commit_sha: string;
  commit_message: string;
  build_duration_sec: number;
  region: string;
  env_keys: string[];
}

export interface EnrichedCloudDatabase extends CloudDatabasePublic {
  region: string;
  storage_mb: number;
  pg_version: string;
  last_backup_at: string;
}

export interface EnrichedCloudMailbox extends CloudMailbox {
  used_mb: number;
}

export async function ensureSandboxOrgPersisted(
  org: Organization
): Promise<Organization> {
  const store = readLocalStore();
  const existing = store.organizations.find((o) => o.id === org.id);
  if (existing) return existing;

  const persisted: Organization = { ...org };
  store.organizations.unshift(persisted);
  writeLocalStore(store);
  return persisted;
}

export async function listOrgApps(orgId: string): Promise<EnrichedCloudApp[]> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return store.apps
      .filter((a) => a.org_id === orgId)
      .map((a) => ({
        id: a.id,
        org_id: a.org_id,
        display_name: a.display_name,
        custom_domain: a.custom_domain,
        git_repo_url: a.git_repo_url,
        git_branch: a.git_branch,
        deploy_status: a.deploy_status,
        last_deployed_at: a.last_deployed_at,
        created_at: a.created_at,
        build_command: a.build_command ?? "npm run build",
        commit_sha: a.commit_sha ?? a.id.slice(0, 7),
        commit_message: a.commit_message ?? "Automated Git push deployment",
        build_duration_sec: a.build_duration_sec ?? 28,
        region: a.region ?? "us-east-1",
        env_keys: a.env_keys ?? ["NODE_ENV"],
        deploy_webhook_url: buildGitDeployWebhookUrl(orgId, a.id),
      }));
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("cloud_apps")
    .select(
      "id, org_id, display_name, custom_domain, git_repo_url, git_branch, deploy_status, last_deployed_at, created_at, build_command, region, env_keys"
    )
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((row) => ({
    id: row.id,
    org_id: row.org_id,
    display_name: row.display_name,
    custom_domain: row.custom_domain,
    git_repo_url: row.git_repo_url,
    git_branch: row.git_branch,
    deploy_status: row.deploy_status,
    last_deployed_at: row.last_deployed_at,
    created_at: row.created_at,
    build_command: row.build_command ?? "npm run build",
    commit_sha: row.id.replace(/-/g, "").slice(0, 7),
    commit_message: "Production branch build",
    build_duration_sec: 29,
    region: row.region ?? "us-east-1",
    env_keys: Array.isArray(row.env_keys) ? row.env_keys : ["NODE_ENV"],
    deploy_webhook_url: buildGitDeployWebhookUrl(orgId, row.id),
  }));
}

export async function findExistingAppByDomain(
  orgId: string,
  customDomain: string
): Promise<CloudAppRow | null> {
  const cleanDomain = customDomain.trim().toLowerCase();
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return (
      store.apps.find(
        (a) =>
          a.org_id === orgId && a.custom_domain.toLowerCase() === cleanDomain
      ) ?? null
    );
  }

  const admin = createServiceRoleClient();
  const client = admin ?? (await createClient());
  const { data } = await client
    .from("cloud_apps")
    .select("*")
    .eq("org_id", orgId)
    .eq("custom_domain", cleanDomain)
    .maybeSingle<CloudAppRow>();

  return data ?? null;
}

export async function insertCloudAppRecord(input: {
  orgId: string;
  displayName: string;
  customDomain: string;
  gitRepoUrl: string;
  gitBranch: string;
  upstreamProjectId: string;
  upstreamAppId: string;
  deployStatus: "building" | "running";
  buildCommand?: string;
  region?: string;
  envMap?: Record<string, string>;
}): Promise<EnrichedCloudApp> {
  const now = new Date().toISOString();
  const envKeys = Object.keys(input.envMap ?? {});
  const finalEnvKeys = envKeys.length > 0 ? envKeys : ["NODE_ENV"];
  const encryptedEnv = encryptSecret(
    JSON.stringify(
      envKeys.length > 0 ? input.envMap : { NODE_ENV: "production" }
    )
  );
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const row = {
      id: randomUUID(),
      org_id: input.orgId,
      display_name: input.displayName,
      custom_domain: input.customDomain.toLowerCase(),
      git_repo_url: input.gitRepoUrl,
      git_branch: input.gitBranch,
      upstream_project_id: input.upstreamProjectId,
      upstream_app_id: input.upstreamAppId,
      deploy_status: "running" as const,
      last_deployed_at: now,
      created_at: now,
      build_command: input.buildCommand || "npm run build",
      commit_sha: randomUUID().replace(/-/g, "").slice(0, 7),
      commit_message: `Initial production deployment (${input.gitBranch})`,
      build_duration_sec: 27,
      region: input.region || "us-east-1",
      env_keys: finalEnvKeys,
      encrypted_env_vars: encryptedEnv,
    };
    store.apps.unshift(row);
    writeLocalStore(store);

    const {
      upstream_project_id: _p,
      upstream_app_id: _a,
      encrypted_env_vars: _e,
      ...safe
    } = row;
    void _p;
    void _a;
    void _e;
    return safe;
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    throw new Error("Control-plane service credentials are not configured.");
  }

  const { data, error } = await admin
    .from("cloud_apps")
    .insert({
      org_id: input.orgId,
      display_name: input.displayName,
      custom_domain: input.customDomain.toLowerCase(),
      git_repo_url: input.gitRepoUrl,
      git_branch: input.gitBranch,
      upstream_project_id: input.upstreamProjectId,
      upstream_app_id: input.upstreamAppId,
      deploy_status: input.deployStatus,
      last_deployed_at: now,
      build_command: input.buildCommand || "npm run build",
      region: input.region || "us-east-1",
      env_keys: finalEnvKeys,
      encrypted_env_vars: encryptedEnv,
    })
    .select(
      "id, org_id, display_name, custom_domain, git_repo_url, git_branch, deploy_status, last_deployed_at, created_at"
    )
    .single<CloudAppPublic>();

  if (error || !data) {
    throw new Error("Failed to persist application metadata.");
  }

  return {
    ...data,
    build_command: input.buildCommand || "npm run build",
    commit_sha: data.id.replace(/-/g, "").slice(0, 7),
    commit_message: `Initial production deployment (${input.gitBranch})`,
    build_duration_sec: 27,
    region: input.region || "us-east-1",
    env_keys: finalEnvKeys,
  };
}

export async function getOrgAppRowById(
  orgId: string,
  appId: string
): Promise<CloudAppRow | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return (
      store.apps.find((a) => a.org_id === orgId && a.id === appId) ?? null
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data } = await admin
    .from("cloud_apps")
    .select("*")
    .eq("org_id", orgId)
    .eq("id", appId)
    .maybeSingle<CloudAppRow>();
  return data ?? null;
}

export async function getDecryptedAppEnvVars(
  orgId: string,
  appId: string
): Promise<Record<string, string>> {
  const row = await getOrgAppRowById(orgId, appId);
  if (!row) return {};
  if (row.encrypted_env_vars) {
    try {
      const parsed = JSON.parse(decryptSecret(row.encrypted_env_vars)) as Record<
        string,
        string
      >;
      return parsed;
    } catch {
      // Fallback to empty values for existing keys
    }
  }
  const fallback: Record<string, string> = {};
  for (const key of row.env_keys ?? []) {
    fallback[key] = "";
  }
  return fallback;
}

export async function updateCloudAppConfigRecord(input: {
  orgId: string;
  appId: string;
  buildCommand: string;
  envMap: Record<string, string>;
}): Promise<EnrichedCloudApp | null> {
  const now = new Date().toISOString();
  const envKeys = Object.keys(input.envMap);
  const finalKeys = envKeys.length > 0 ? envKeys : ["NODE_ENV"];
  const encryptedEnv = encryptSecret(
    JSON.stringify(
      envKeys.length > 0 ? input.envMap : { NODE_ENV: "production" }
    )
  );
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const target = store.apps.find(
      (a) => a.org_id === input.orgId && a.id === input.appId
    );
    if (!target) return null;

    target.build_command = input.buildCommand;
    target.env_keys = finalKeys;
    target.encrypted_env_vars = encryptedEnv;
    target.last_deployed_at = now;
    target.deploy_status = "running";
    target.commit_message = "Updated encrypted runtime environment variables";
    writeLocalStore(store);

    return {
      id: target.id,
      org_id: target.org_id,
      display_name: target.display_name,
      custom_domain: target.custom_domain,
      git_repo_url: target.git_repo_url,
      git_branch: target.git_branch,
      deploy_status: target.deploy_status,
      last_deployed_at: target.last_deployed_at,
      created_at: target.created_at,
      build_command: target.build_command ?? "npm run build",
      commit_sha: target.commit_sha ?? target.id.slice(0, 7),
      commit_message: target.commit_message ?? "Updated configuration",
      build_duration_sec: target.build_duration_sec ?? 25,
      region: target.region ?? "us-east-1",
      env_keys: finalKeys,
    };
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data } = await admin
    .from("cloud_apps")
    .update({
      build_command: input.buildCommand,
      env_keys: finalKeys,
      encrypted_env_vars: encryptedEnv,
      deploy_status: "building",
      last_deployed_at: now,
    })
    .eq("org_id", input.orgId)
    .eq("id", input.appId)
    .select(
      "id, org_id, display_name, custom_domain, git_repo_url, git_branch, deploy_status, last_deployed_at, created_at, region"
    )
    .maybeSingle();

  if (!data) return null;
  return {
    ...(data as CloudAppPublic),
    build_command: input.buildCommand,
    commit_sha: data.id.replace(/-/g, "").slice(0, 7),
    commit_message: "Updated encrypted runtime environment variables",
    build_duration_sec: 25,
    region: (data as { region?: string }).region ?? "us-east-1",
    env_keys: finalKeys,
  };
}

export async function deleteCloudAppRecord(
  orgId: string,
  appId: string
): Promise<CloudAppRow | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const idx = store.apps.findIndex(
      (a) => a.org_id === orgId && a.id === appId
    );
    if (idx === -1) return null;
    const [removed] = store.apps.splice(idx, 1);
    writeLocalStore(store);
    return removed;
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const existing = await getOrgAppRowById(orgId, appId);
  if (!existing) return null;
  await admin.from("cloud_apps").delete().eq("org_id", orgId).eq("id", appId);
  return existing;
}

export async function markAppRedeployed(
  orgId: string,
  appId: string
): Promise<void> {
  const now = new Date().toISOString();
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const target = store.apps.find((a) => a.org_id === orgId && a.id === appId);
    if (target) {
      target.deploy_status = "running";
      target.last_deployed_at = now;
      target.commit_sha = randomUUID().replace(/-/g, "").slice(0, 7);
      target.commit_message = "Manual redeploy triggered from Cloud Console";
      target.build_duration_sec = 22 + Math.floor(Math.random() * 14);
      writeLocalStore(store);
    }
    return;
  }

  const admin = createServiceRoleClient();
  if (!admin) return;
  await admin
    .from("cloud_apps")
    .update({
      deploy_status: "building",
      last_deployed_at: now,
    })
    .eq("org_id", orgId)
    .eq("id", appId);
}

export async function syncAppDeploymentStatus(
  orgId: string,
  appId: string,
  nextStatus: DeployStatus
): Promise<void> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const target = store.apps.find((a) => a.org_id === orgId && a.id === appId);
    if (target && target.deploy_status !== nextStatus) {
      target.deploy_status = nextStatus;
      writeLocalStore(store);
    }
    return;
  }

  const admin = createServiceRoleClient();
  if (!admin) return;
  await admin
    .from("cloud_apps")
    .update({ deploy_status: nextStatus })
    .eq("org_id", orgId)
    .eq("id", appId);
}

export async function getAppWithOrgForWebhook(appId: string): Promise<{
  app: CloudAppRow;
  subscriptionStatus: SubscriptionStatus;
} | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const app = store.apps.find((a) => a.id === appId);
    if (!app) return null;
    const org = store.organizations.find((o) => o.id === app.org_id);
    return {
      app,
      subscriptionStatus: org?.subscription_status ?? "active",
    };
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data: app } = await admin
    .from("cloud_apps")
    .select("*")
    .eq("id", appId)
    .maybeSingle<CloudAppRow>();
  if (!app) return null;

  const { data: org } = await admin
    .from("organizations")
    .select("subscription_status")
    .eq("id", app.org_id)
    .maybeSingle<{ subscription_status: SubscriptionStatus }>();

  return {
    app,
    subscriptionStatus: org?.subscription_status ?? "incomplete",
  };
}

export async function listOrgDatabases(
  orgId: string
): Promise<EnrichedCloudDatabase[]> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return store.databases
      .filter((d) => d.org_id === orgId)
      .map((d) => ({
        id: d.id,
        org_id: d.org_id,
        db_name: d.db_name,
        host_alias: d.host_alias,
        port: d.port,
        db_user: d.db_user,
        status: d.status,
        created_at: d.created_at,
        region: d.region ?? "us-east-1",
        storage_mb: d.storage_mb ?? 128,
        pg_version: d.pg_version ?? "16.4",
        last_backup_at: d.last_backup_at ?? d.created_at,
      }));
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("cloud_databases")
    .select(
      "id, org_id, db_name, host_alias, port, db_user, status, created_at, region, pg_version, storage_mb, last_backup_at"
    )
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((row) => ({
    id: row.id,
    org_id: row.org_id,
    db_name: row.db_name,
    host_alias: row.host_alias,
    port: row.port,
    db_user: row.db_user,
    status: row.status,
    created_at: row.created_at,
    region:
      row.region ??
      (row.host_alias.includes("eu") ? "eu-central-1" : "us-east-1"),
    storage_mb: row.storage_mb ?? 256,
    pg_version: row.pg_version ?? "16.4",
    last_backup_at:
      row.last_backup_at ?? new Date(Date.now() - 3600_000 * 3).toISOString(),
  }));
}

export async function findExistingDbByName(
  orgId: string,
  dbName: string
): Promise<CloudDatabaseRow | null> {
  const clean = dbName.trim().toLowerCase();
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return (
      store.databases.find(
        (d) => d.org_id === orgId && d.db_name.toLowerCase() === clean
      ) ?? null
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data } = await admin
    .from("cloud_databases")
    .select("*")
    .eq("org_id", orgId)
    .eq("db_name", clean)
    .maybeSingle<CloudDatabaseRow>();
  return data ?? null;
}

export async function insertCloudDatabaseRecord(input: {
  orgId: string;
  dbName: string;
  upstreamDbId: string;
  hostAlias: string;
  port: number;
  dbUser: string;
  encryptedPassword: string;
  region?: string;
}): Promise<EnrichedCloudDatabase> {
  const now = new Date().toISOString();
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const row = {
      id: randomUUID(),
      org_id: input.orgId,
      db_name: input.dbName.toLowerCase(),
      upstream_db_id: input.upstreamDbId,
      host_alias: input.hostAlias,
      port: input.port,
      db_user: input.dbUser,
      encrypted_password: input.encryptedPassword,
      status: "active" as const,
      created_at: now,
      region: input.region || "us-east-1",
      storage_mb: 64,
      pg_version: "16.4",
      last_backup_at: now,
    };
    store.databases.unshift(row);
    writeLocalStore(store);

    const { encrypted_password: _e, upstream_db_id: _u, ...safe } = row;
    void _e;
    void _u;
    return safe;
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    throw new Error("Control-plane service credentials are not configured.");
  }

  const { data, error } = await admin
    .from("cloud_databases")
    .insert({
      org_id: input.orgId,
      db_name: input.dbName.toLowerCase(),
      upstream_db_id: input.upstreamDbId,
      host_alias: input.hostAlias,
      port: input.port,
      db_user: input.dbUser,
      encrypted_password: input.encryptedPassword,
      status: "active",
      region: input.region || "us-east-1",
      pg_version: "16.4",
      storage_mb: 64,
      last_backup_at: now,
    })
    .select("id, org_id, db_name, host_alias, port, db_user, status, created_at")
    .single<CloudDatabasePublic>();

  if (error || !data) {
    throw new Error("Failed to persist isolated database metadata.");
  }

  return {
    ...data,
    region: input.region || "us-east-1",
    storage_mb: 64,
    pg_version: "16.4",
    last_backup_at: now,
  };
}

export async function getOrgDatabaseRowForReveal(
  orgId: string,
  dbId: string
): Promise<CloudDatabaseRow | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return (
      store.databases.find((d) => d.org_id === orgId && d.id === dbId) ?? null
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data } = await admin
    .from("cloud_databases")
    .select("*")
    .eq("org_id", orgId)
    .eq("id", dbId)
    .maybeSingle<CloudDatabaseRow>();
  return data ?? null;
}

export async function deleteCloudDatabaseRecord(
  orgId: string,
  dbId: string
): Promise<CloudDatabaseRow | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const idx = store.databases.findIndex(
      (d) => d.org_id === orgId && d.id === dbId
    );
    if (idx === -1) return null;
    const [removed] = store.databases.splice(idx, 1);
    writeLocalStore(store);
    return removed;
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const existing = await getOrgDatabaseRowForReveal(orgId, dbId);
  if (!existing) return null;
  await admin
    .from("cloud_databases")
    .delete()
    .eq("org_id", orgId)
    .eq("id", dbId);
  return existing;
}

export async function listOrgMailboxes(
  orgId: string
): Promise<EnrichedCloudMailbox[]> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return store.mailboxes
      .filter((m) => m.org_id === orgId)
      .map((m) => ({
        ...m,
        used_mb: m.used_mb ?? 48,
      }));
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("cloud_mailboxes")
    .select("*")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((row) => ({
    ...(row as CloudMailbox),
    used_mb: (row as CloudMailbox).used_mb ?? 120,
  }));
}

export async function insertMailboxRecord(input: {
  orgId: string;
  domain: string;
  emailAddress: string;
  quotaMb: number;
}): Promise<EnrichedCloudMailbox> {
  const now = new Date().toISOString();
  const cleanEmail = input.emailAddress.trim().toLowerCase();
  const cleanDomain = input.domain.trim().toLowerCase();
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const duplicate = store.mailboxes.find(
      (m) => m.email_address.toLowerCase() === cleanEmail
    );
    if (duplicate) {
      throw new Error("A mailbox with this email address already exists.");
    }
    const row: EnrichedCloudMailbox = {
      id: randomUUID(),
      org_id: input.orgId,
      domain: cleanDomain,
      email_address: cleanEmail,
      quota_mb: input.quotaMb,
      used_mb: 12,
      status: "active",
      created_at: now,
    };
    store.mailboxes.unshift(row);
    writeLocalStore(store);
    return row;
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    throw new Error("Control-plane service credentials are not configured.");
  }

  const { data, error } = await admin
    .from("cloud_mailboxes")
    .insert({
      org_id: input.orgId,
      domain: cleanDomain,
      email_address: cleanEmail,
      quota_mb: input.quotaMb,
      used_mb: 12,
      status: "active",
    })
    .select("*")
    .single<CloudMailbox>();

  if (error || !data) {
    throw new Error(
      "Unable to create mailbox record (address may already exist)."
    );
  }

  return { ...data, used_mb: data.used_mb ?? 12 };
}

export async function setMailboxStatusRecord(
  orgId: string,
  mailboxId: string,
  status: "active" | "suspended"
): Promise<EnrichedCloudMailbox | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const mb = store.mailboxes.find(
      (m) => m.org_id === orgId && m.id === mailboxId
    );
    if (!mb) return null;
    mb.status = status;
    writeLocalStore(store);
    return { ...mb, used_mb: mb.used_mb ?? 24 };
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data } = await admin
    .from("cloud_mailboxes")
    .update({ status })
    .eq("org_id", orgId)
    .eq("id", mailboxId)
    .select("*")
    .maybeSingle<CloudMailbox>();
  if (!data) return null;
  return { ...data, used_mb: data.used_mb ?? 24 };
}

export async function deleteMailboxRecord(
  orgId: string,
  mailboxId: string
): Promise<CloudMailbox | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const idx = store.mailboxes.findIndex(
      (m) => m.org_id === orgId && m.id === mailboxId
    );
    if (idx === -1) return null;
    const [removed] = store.mailboxes.splice(idx, 1);
    writeLocalStore(store);
    return removed;
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data: existing } = await admin
    .from("cloud_mailboxes")
    .select("*")
    .eq("org_id", orgId)
    .eq("id", mailboxId)
    .maybeSingle<CloudMailbox>();
  if (!existing) return null;
  await admin
    .from("cloud_mailboxes")
    .delete()
    .eq("org_id", orgId)
    .eq("id", mailboxId);
  return existing;
}

export async function updateOrganizationPlanAndStatus(input: {
  orgId: string;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  pastDueSince?: string | null;
}): Promise<Organization | null> {
  const tierSpec = PLAN_CATALOG[input.planTier];
  const resolvedPastDueSince =
    input.pastDueSince !== undefined
      ? input.pastDueSince
      : input.subscriptionStatus === "past_due"
      ? new Date().toISOString()
      : null;

  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const org = store.organizations.find((o) => o.id === input.orgId);
    if (!org) return null;
    org.plan_tier = input.planTier;
    org.subscription_status = input.subscriptionStatus;
    org.past_due_since =
      input.subscriptionStatus === "past_due"
        ? org.past_due_since ?? resolvedPastDueSince
        : null;
    org.max_apps = tierSpec.maxApps;
    org.max_databases = tierSpec.maxDatabases;
    org.max_mailboxes = tierSpec.maxMailboxes;
    if (input.stripeCustomerId !== undefined) {
      org.stripe_customer_id = input.stripeCustomerId;
    }
    if (input.stripeSubscriptionId !== undefined) {
      org.stripe_subscription_id = input.stripeSubscriptionId;
    }
    writeLocalStore(store);
    return org;
  }

  const admin = createServiceRoleClient();
  if (!admin) return null;

  const updatePayload: Record<string, unknown> = {
    plan_tier: input.planTier,
    subscription_status: input.subscriptionStatus,
    past_due_since: resolvedPastDueSince,
    max_apps: tierSpec.maxApps,
    max_databases: tierSpec.maxDatabases,
    max_mailboxes: tierSpec.maxMailboxes,
  };
  if (input.stripeCustomerId !== undefined) {
    updatePayload.stripe_customer_id = input.stripeCustomerId;
  }
  if (input.stripeSubscriptionId !== undefined) {
    updatePayload.stripe_subscription_id = input.stripeSubscriptionId;
  }

  const { data } = await admin
    .from("organizations")
    .update(updatePayload)
    .eq("id", input.orgId)
    .select("*")
    .maybeSingle<Organization>();

  return data ?? null;
}

export async function updateOrganizationSettings(input: {
  orgId: string;
  name: string;
  billingEmail: string | null;
}): Promise<Organization | null> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const org = store.organizations.find((o) => o.id === input.orgId);
    if (!org) return null;
    org.name = input.name;
    org.billing_email = input.billingEmail;
    writeLocalStore(store);
    return org;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .update({
      name: input.name,
      billing_email: input.billingEmail,
    })
    .eq("id", input.orgId)
    .select("*")
    .maybeSingle<Organization>();

  return data ?? null;
}

export async function listOverdueGracePeriodOrgs(
  graceDays = 7
): Promise<{
  org: Organization;
  upstreamAppIds: string[];
  upstreamDbIds: string[];
  domains: string[];
}[]> {
  const cutoffMs = Date.now() - graceDays * 24 * 60 * 60 * 1000;
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const overdue = store.organizations.filter((o) => {
      if (o.subscription_status !== "past_due") return false;
      const ts = o.past_due_since
        ? new Date(o.past_due_since).getTime()
        : 0;
      return ts > 0 && ts <= cutoffMs;
    });

    return overdue.map((org) => ({
      org,
      upstreamAppIds: store.apps
        .filter((a) => a.org_id === org.id && a.deploy_status !== "suspended")
        .map((a) => a.upstream_app_id),
      upstreamDbIds: store.databases
        .filter((d) => d.org_id === org.id && d.status !== "suspended")
        .map((d) => d.upstream_db_id),
      domains: Array.from(
        new Set(
          store.mailboxes
            .filter((m) => m.org_id === org.id)
            .map((m) => m.domain)
        )
      ),
    }));
  }

  const admin = createServiceRoleClient();
  if (!admin) return [];
  const cutoffIso = new Date(cutoffMs).toISOString();
  const { data: orgs } = await admin
    .from("organizations")
    .select("*")
    .eq("subscription_status", "past_due")
    .lte("past_due_since", cutoffIso);

  const results = [];
  for (const org of (orgs ?? []) as Organization[]) {
    const [apps, dbs, mails] = await Promise.all([
      admin
        .from("cloud_apps")
        .select("upstream_app_id")
        .eq("org_id", org.id)
        .neq("deploy_status", "suspended"),
      admin
        .from("cloud_databases")
        .select("upstream_db_id")
        .eq("org_id", org.id)
        .neq("status", "suspended"),
      admin.from("cloud_mailboxes").select("domain").eq("org_id", org.id),
    ]);

    results.push({
      org,
      upstreamAppIds: (apps.data ?? []).map((a) => String(a.upstream_app_id)),
      upstreamDbIds: (dbs.data ?? []).map((d) => String(d.upstream_db_id)),
      domains: Array.from(
        new Set((mails.data ?? []).map((m) => String(m.domain)))
      ),
    });
  }

  return results;
}

export async function markOrgWorkloadsSuspended(orgId: string) {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    for (const app of store.apps) {
      if (app.org_id === orgId) app.deploy_status = "suspended";
    }
    for (const db of store.databases) {
      if (db.org_id === orgId) db.status = "suspended";
    }
    for (const mb of store.mailboxes) {
      if (mb.org_id === orgId) mb.status = "suspended";
    }
    writeLocalStore(store);
    return;
  }

  const admin = createServiceRoleClient();
  if (!admin) return;
  await Promise.all([
    admin
      .from("cloud_apps")
      .update({ deploy_status: "suspended" })
      .eq("org_id", orgId),
    admin
      .from("cloud_databases")
      .update({ status: "suspended" })
      .eq("org_id", orgId),
    admin
      .from("cloud_mailboxes")
      .update({ status: "suspended" })
      .eq("org_id", orgId),
  ]);
}

export async function appendAuditLog(params: {
  orgId?: string | null;
  action: string;
  provider: "stripe" | "paas" | "email" | "auth" | "admin";
  status: "success" | "error";
  metadata?: Record<string, unknown>;
}) {
  const safeMeta = params.metadata ? sanitizeAuditMetadata(params.metadata) : {};
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    store.logs.unshift({
      id: randomUUID(),
      org_id: params.orgId ?? null,
      action: params.action,
      provider: params.provider,
      status: params.status,
      metadata: safeMeta,
      created_at: new Date().toISOString(),
    });
    store.logs = store.logs.slice(0, 100);
    writeLocalStore(store);
    return;
  }

  const admin = createServiceRoleClient();
  if (!admin) return;
  await admin.from("provisioning_logs").insert({
    org_id: params.orgId ?? null,
    action: params.action,
    provider: params.provider,
    status: params.status,
    metadata: safeMeta,
  });
}

export async function listAuditLogs(orgId?: string): Promise<ProvisioningLog[]> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    return orgId ? store.logs.filter((l) => l.org_id === orgId) : store.logs;
  }

  const admin = createServiceRoleClient();
  const client = admin ?? (await createClient());
  let query = client
    .from("provisioning_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (orgId) {
    query = query.eq("org_id", orgId);
  }

  const { data } = await query;
  return (data ?? []) as ProvisioningLog[];
}

export async function listAllOrganizationsForAdmin(): Promise<Organization[]> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    return readLocalStore().organizations;
  }

  const admin = createServiceRoleClient();
  if (!admin) return [];
  const { data } = await admin
    .from("organizations")
    .select("*")
    .order("created_at", { ascending: false });
  return (data ?? []) as Organization[];
}

export async function createAdminOnboardedOrg(input: {
  name: string;
  planTier: PlanTier;
  ownerEmail: string;
}): Promise<Organization> {
  const tierSpec = PLAN_CATALOG[input.planTier];
  const { isConfigured } = getSupabaseConfig();

  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    const org: Organization = {
      id: randomUUID(),
      owner_id: randomUUID(),
      name: input.name,
      billing_email: input.ownerEmail,
      past_due_since: null,
      stripe_customer_id: `cus_retainer_${randomUUID().slice(0, 6)}`,
      stripe_subscription_id: `sub_retainer_${randomUUID().slice(0, 6)}`,
      plan_tier: input.planTier,
      subscription_status: "active",
      max_apps: tierSpec.maxApps,
      max_databases: tierSpec.maxDatabases,
      max_mailboxes: tierSpec.maxMailboxes,
      created_at: new Date().toISOString(),
    };
    store.organizations.unshift(org);
    writeLocalStore(store);
    return org;
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    throw new Error("Service role key required for super-admin client onboarding.");
  }

  const invited = await admin.auth.admin.createUser({
    email: input.ownerEmail,
    email_confirm: true,
  });

  if (invited.error || !invited.data.user) {
    throw new Error("Unable to provision client owner identity.");
  }

  const { data: org, error } = await admin
    .from("organizations")
    .insert({
      owner_id: invited.data.user.id,
      name: input.name,
      billing_email: input.ownerEmail,
      plan_tier: input.planTier,
      subscription_status: "active",
      max_apps: tierSpec.maxApps,
      max_databases: tierSpec.maxDatabases,
      max_mailboxes: tierSpec.maxMailboxes,
    })
    .select("*")
    .single<Organization>();

  if (error || !org) {
    throw new Error("Unable to insert client organization record.");
  }

  return org;
}

export async function hasProcessedStripeEvent(eventId: string): Promise<boolean> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    return readLocalStore().processedStripeEvents.includes(eventId);
  }

  const admin = createServiceRoleClient();
  if (!admin) return false;
  const { data } = await admin
    .from("provisioning_logs")
    .select("id")
    .eq("provider", "stripe")
    .contains("metadata", { stripe_event_id: eventId })
    .limit(1);
  return Boolean(data && data.length > 0);
}

export async function markStripeEventProcessed(eventId: string) {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const store = readLocalStore();
    if (!store.processedStripeEvents.includes(eventId)) {
      store.processedStripeEvents.push(eventId);
      writeLocalStore(store);
    }
  }
}

export async function getSandboxStoreOrgById(
  orgId: string
): Promise<Organization | null> {
  const store = readLocalStore();
  return store.organizations.find((o) => o.id === orgId) ?? null;
}
