-- ============================================================================
-- Phase 1 Control-Plane Schema & Strict Row-Level Security (Supabase Postgres)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tenants / Organizations
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plan_tier TEXT CHECK (plan_tier IN ('launch', 'scale', 'dedicated')) DEFAULT 'launch' NOT NULL,
  subscription_status TEXT CHECK (subscription_status IN ('active', 'past_due', 'canceled', 'incomplete')) DEFAULT 'incomplete' NOT NULL,
  max_apps INT NOT NULL DEFAULT 1 CHECK (max_apps >= 0),
  max_databases INT NOT NULL DEFAULT 0 CHECK (max_databases >= 0),
  max_mailboxes INT NOT NULL DEFAULT 5 CHECK (max_mailboxes >= 0),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner_id ON public.organizations(owner_id);

-- 2. Deployed Web Applications (Mapped to upstream PaaS engine)
CREATE TABLE IF NOT EXISTS public.cloud_apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  display_name TEXT NOT NULL,
  custom_domain TEXT NOT NULL,
  git_repo_url TEXT NOT NULL,
  git_branch TEXT DEFAULT 'main' NOT NULL,
  upstream_project_id TEXT NOT NULL,
  upstream_app_id TEXT NOT NULL,
  deploy_status TEXT CHECK (deploy_status IN ('pending', 'building', 'running', 'failed', 'suspended')) DEFAULT 'pending' NOT NULL,
  last_deployed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT uq_cloud_apps_org_domain UNIQUE (org_id, custom_domain)
);

CREATE INDEX IF NOT EXISTS idx_cloud_apps_org_id ON public.cloud_apps(org_id);

-- 3. Managed Databases (Isolated Postgres / Supabase Instances)
CREATE TABLE IF NOT EXISTS public.cloud_databases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  db_name TEXT NOT NULL,
  upstream_db_id TEXT NOT NULL,
  host_alias TEXT NOT NULL,
  port INT DEFAULT 5432 NOT NULL,
  db_user TEXT NOT NULL,
  encrypted_password TEXT NOT NULL, -- AES-256-GCM encrypted at rest (v1:iv:tag:ciphertext)
  status TEXT CHECK (status IN ('active', 'provisioning', 'suspended', 'error')) DEFAULT 'active' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT uq_cloud_databases_org_dbname UNIQUE (org_id, db_name)
);

CREATE INDEX IF NOT EXISTS idx_cloud_databases_org_id ON public.cloud_databases(org_id);

-- 4. Custom Domain Mailboxes
CREATE TABLE IF NOT EXISTS public.cloud_mailboxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  domain TEXT NOT NULL,
  email_address TEXT UNIQUE NOT NULL,
  quota_mb INT DEFAULT 2048 NOT NULL CHECK (quota_mb > 0),
  status TEXT CHECK (status IN ('active', 'suspended')) DEFAULT 'active' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cloud_mailboxes_org_id ON public.cloud_mailboxes(org_id);

-- 5. Audit & Provisioning Logs
-- SECURITY RULE: NEVER store raw passwords, API keys, or upstream vendor payloads in metadata.
CREATE TABLE IF NOT EXISTS public.provisioning_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  provider TEXT CHECK (provider IN ('stripe', 'paas', 'email', 'auth', 'admin')) NOT NULL,
  status TEXT CHECK (status IN ('success', 'error')) NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_provisioning_logs_org_id ON public.provisioning_logs(org_id);
CREATE INDEX IF NOT EXISTS idx_provisioning_logs_created_at ON public.provisioning_logs(created_at DESC);

-- ============================================================================
-- Row-Level Security (RLS) Enforcement
-- ============================================================================

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_databases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_mailboxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provisioning_logs ENABLE ROW LEVEL SECURITY;

-- Prevent non-service-role callers from self-escalating billing status or quotas
CREATE OR REPLACE FUNCTION public.protect_organization_billing_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
     AND auth.role() IS DISTINCT FROM 'service_role' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.stripe_customer_id := NULL;
      NEW.stripe_subscription_id := NULL;
      NEW.plan_tier := 'launch';
      NEW.subscription_status := 'incomplete';
      NEW.max_apps := 1;
      NEW.max_databases := 0;
      NEW.max_mailboxes := 5;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.owner_id := OLD.owner_id;
      NEW.stripe_customer_id := OLD.stripe_customer_id;
      NEW.stripe_subscription_id := OLD.stripe_subscription_id;
      NEW.plan_tier := OLD.plan_tier;
      NEW.subscription_status := OLD.subscription_status;
      NEW.max_apps := OLD.max_apps;
      NEW.max_databases := OLD.max_databases;
      NEW.max_mailboxes := OLD.max_mailboxes;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_organization_billing ON public.organizations;
CREATE TRIGGER trg_protect_organization_billing
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_organization_billing_columns();

-- 1. Organizations Policies (auth.uid() = owner_id)
CREATE POLICY "organizations_select_own"
  ON public.organizations
  FOR SELECT
  TO authenticated
  USING (auth.uid() = owner_id);

CREATE POLICY "organizations_insert_own"
  ON public.organizations
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "organizations_update_own"
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- 2. Cloud Apps Policies (strictly scoped via parent organization owner_id = auth.uid())
CREATE POLICY "cloud_apps_select_own_org"
  ON public.cloud_apps
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = cloud_apps.org_id
        AND o.owner_id = auth.uid()
    )
  );

-- 3. Cloud Databases Policies (strictly scoped via parent organization owner_id = auth.uid())
CREATE POLICY "cloud_databases_select_own_org"
  ON public.cloud_databases
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = cloud_databases.org_id
        AND o.owner_id = auth.uid()
    )
  );

-- 4. Cloud Mailboxes Policies (strictly scoped via parent organization owner_id = auth.uid())
CREATE POLICY "cloud_mailboxes_select_own_org"
  ON public.cloud_mailboxes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = cloud_mailboxes.org_id
        AND o.owner_id = auth.uid()
    )
  );

-- 5. Provisioning Logs Policies (tenants may inspect safe audit events for their own org)
CREATE POLICY "provisioning_logs_select_own_org"
  ON public.provisioning_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = provisioning_logs.org_id
        AND o.owner_id = auth.uid()
    )
  );
