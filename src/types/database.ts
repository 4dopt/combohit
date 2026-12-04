export type PlanTier = "launch" | "scale" | "dedicated";
export type SubscriptionStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "incomplete";

export type DeployStatus =
  | "pending"
  | "building"
  | "running"
  | "failed"
  | "suspended";

export interface Organization {
  id: string;
  owner_id: string;
  name: string;
  billing_email?: string | null;
  past_due_since?: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_tier: PlanTier;
  subscription_status: SubscriptionStatus;
  max_apps: number;
  max_databases: number;
  max_mailboxes: number;
  created_at: string;
}

/**
 * Client-safe representation of a deployed web app.
 * Note: upstream_project_id, upstream_app_id, and encrypted_env_vars are omitted
 * from client responses to preserve strict white-label & secret isolation.
 */
export interface CloudAppPublic {
  id: string;
  org_id: string;
  display_name: string;
  custom_domain: string;
  git_repo_url: string;
  git_branch: string;
  deploy_status: DeployStatus;
  last_deployed_at: string | null;
  created_at: string;
}

export interface CloudAppRow extends CloudAppPublic {
  upstream_project_id: string;
  upstream_app_id: string;
  build_command?: string;
  region?: string;
  env_keys?: string[];
  encrypted_env_vars?: string | null;
}

/**
 * Client-safe representation of a managed database.
 * NEVER include encrypted_password or upstream_db_id in serialized client props.
 */
export interface CloudDatabasePublic {
  id: string;
  org_id: string;
  db_name: string;
  host_alias: string;
  port: number;
  db_user: string;
  status: "active" | "provisioning" | "suspended" | "error";
  created_at: string;
}

export interface CloudDatabaseRow extends CloudDatabasePublic {
  upstream_db_id: string;
  encrypted_password: string;
  region?: string;
  pg_version?: string;
  storage_mb?: number;
  last_backup_at?: string;
}

export interface CloudMailbox {
  id: string;
  org_id: string;
  domain: string;
  email_address: string;
  quota_mb: number;
  used_mb?: number;
  status: "active" | "suspended";
  created_at: string;
}

export interface ProvisioningLog {
  id: string;
  org_id: string | null;
  action: string;
  provider: "stripe" | "paas" | "email" | "auth" | "admin";
  status: "success" | "error";
  metadata: Record<string, unknown> | null;
  created_at: string;
}
