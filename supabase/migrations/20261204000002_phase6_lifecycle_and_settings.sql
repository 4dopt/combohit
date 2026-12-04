-- ============================================================================
-- Phase 6: Extended Resource Metadata, Lifecycle Columns & Workspace Settings
-- ============================================================================

-- 1. Extend organizations with billing_email and past_due_since timestamp
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS billing_email TEXT,
  ADD COLUMN IF NOT EXISTS past_due_since TIMESTAMPTZ;

-- 2. Extend cloud_apps with build_command, region, and AES-256-GCM encrypted env vars
ALTER TABLE public.cloud_apps
  ADD COLUMN IF NOT EXISTS build_command TEXT NOT NULL DEFAULT 'npm run build',
  ADD COLUMN IF NOT EXISTS region TEXT NOT NULL DEFAULT 'us-east-1',
  ADD COLUMN IF NOT EXISTS env_keys TEXT[] NOT NULL DEFAULT ARRAY['NODE_ENV']::TEXT[],
  ADD COLUMN IF NOT EXISTS encrypted_env_vars TEXT; -- AES-256-GCM encrypted JSON map

-- 3. Extend cloud_databases with region, pg_version, storage_mb, and last_backup_at
ALTER TABLE public.cloud_databases
  ADD COLUMN IF NOT EXISTS region TEXT NOT NULL DEFAULT 'us-east-1',
  ADD COLUMN IF NOT EXISTS pg_version TEXT NOT NULL DEFAULT '16.4',
  ADD COLUMN IF NOT EXISTS storage_mb INT NOT NULL DEFAULT 64,
  ADD COLUMN IF NOT EXISTS last_backup_at TIMESTAMPTZ DEFAULT now();

-- 4. Extend cloud_mailboxes with used_mb telemetry
ALTER TABLE public.cloud_mailboxes
  ADD COLUMN IF NOT EXISTS used_mb INT NOT NULL DEFAULT 12 CHECK (used_mb >= 0);

-- 5. Update billing protection trigger so tenants can update `name` and `billing_email`
--    while keeping `past_due_since`, `subscription_status`, `plan_tier`, and quotas locked.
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
      NEW.past_due_since := NULL;
      NEW.max_apps := 1;
      NEW.max_databases := 0;
      NEW.max_mailboxes := 5;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.owner_id := OLD.owner_id;
      NEW.stripe_customer_id := OLD.stripe_customer_id;
      NEW.stripe_subscription_id := OLD.stripe_subscription_id;
      NEW.plan_tier := OLD.plan_tier;
      NEW.subscription_status := OLD.subscription_status;
      NEW.past_due_since := OLD.past_due_since;
      NEW.max_apps := OLD.max_apps;
      NEW.max_databases := OLD.max_databases;
      NEW.max_mailboxes := OLD.max_mailboxes;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
