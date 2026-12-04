# PROJECT SPECIFICATION: White-Label Managed Cloud, Database & Email Portal

## 1. SYSTEM OBJECTIVE & PRODUCT OVERVIEW
Build a multi-tenant, white-label SaaS customer portal and provisioning engine (`app.yourcloudbrand.com`) that resells **Git-push web hosting**, **isolated managed PostgreSQL/Supabase databases**, and **custom domain business email** at high margins under an independent brand.

### Core Value Proposition
Clients do not interact with raw infrastructure providers. They log into a clean, minimalist, high-contrast portal to:
1. Subscribe to a bundled monthly plan via **Stripe**.
2. Connect a Git repository (or view deployments pushed by the agency) for Netlify-style automatic CI/CD builds.
3. Access isolated PostgreSQL/Supabase database credentials and daily backup status.
4. Create/manage `@theirdomain.com` email mailboxes and view copy-paste DNS records (`A`, `CNAME`, `MX`, `TXT`).
5. Automatically get provisioned upon Stripe checkout and suspended upon payment failure.

---

## 2. TECH STACK & UPSTREAM INFRASTRUCTURE

* **Frontend Framework:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, Shadcn/UI (clean, minimalist, crisp typography, light/high-contrast enterprise aesthetic).
* **Control-Plane Database & Auth:** Supabase (PostgreSQL + Row-Level Security + Supabase Auth for tenant login).
* **Billing & Subscriptions:** Stripe Checkout, Stripe Customer Portal, and Stripe Webhooks.
* **Upstream Hosting & DB Engine:** Self-hosted **Dokploy** (or **Coolify**) on a bare-metal VPS (Hetzner/DigitalOcean) exposed via private REST API.
  * *Dokploy Auth:* `x-api-key` header against `https://paas-internal.yourcloudbrand.com/api/...`
  * *Coolify Auth:* `Authorization: Bearer <token>` against `https://paas-internal.yourcloudbrand.com/api/v1/...`
* **Upstream Email Engine:** **MXroute Reseller** (DirectAdmin API) or **20i / Zoho Mail Partner API** for programmatic mailbox creation, password resets, and quota enforcement.

---

## 3. CONTROL-PLANE DATABASE SCHEMA (SUPABASE POSTGRES)

Create the following tables with strict Row-Level Security (`auth.uid() = owner_id` / org membership):

```sql
-- 1. Tenants / Organizations
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) NOT NULL,
  name TEXT NOT NULL,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plan_tier TEXT CHECK (plan_tier IN ('launch', 'scale', 'dedicated')) DEFAULT 'launch',
  subscription_status TEXT CHECK (subscription_status IN ('active', 'past_due', 'canceled', 'incomplete')) DEFAULT 'incomplete',
  max_apps INT NOT NULL DEFAULT 1,
  max_databases INT NOT NULL DEFAULT 0,
  max_mailboxes INT NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Deployed Web Applications (Mapped to Dokploy/Coolify)
CREATE TABLE cloud_apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  display_name TEXT NOT NULL,
  custom_domain TEXT NOT NULL,
  git_repo_url TEXT NOT NULL,
  git_branch TEXT DEFAULT 'main',
  upstream_project_id TEXT NOT NULL,
  upstream_app_id TEXT NOT NULL,
  deploy_status TEXT DEFAULT 'pending',
  last_deployed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Managed Databases (Isolated Postgres / Supabase Instances)
CREATE TABLE cloud_databases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  db_name TEXT NOT NULL,
  upstream_db_id TEXT NOT NULL,
  host_alias TEXT NOT NULL,
  port INT DEFAULT 5432,
  db_user TEXT NOT NULL,
  encrypted_password TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Custom Domain Mailboxes
CREATE TABLE cloud_mailboxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  domain TEXT NOT NULL,
  email_address TEXT UNIQUE NOT NULL,
  quota_mb INT DEFAULT 2048,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Audit & Provisioning Logs
CREATE TABLE provisioning_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

---

## 4. BACKEND API & WEBHOOK ARCHITECTURE
Build all provisioning logic inside Next.js Route Handlers (`/app/api/...`) using a Service Adapter Pattern so upstream providers can be swapped without changing frontend code.

### A. Provider Adapters (`/lib/providers/`)
* **`paasAdapter.ts`** (Dokploy / Coolify Integration)
  * `createProjectAndApp({ orgId, name, repoUrl, branch, domain })`
  * `triggerDeploy(upstreamAppId)`
  * `createIsolatedPostgres({ orgId, dbName })`
  * `suspendOrgResources(orgId)` / `resumeOrgResources(orgId)`
* **`emailAdapter.ts`** (Reseller Mail API Integration)
  * `provisionDomainZone(domain)`
  * `createMailbox({ email, password, quotaMb })`
  * `resetMailboxPassword({ email, newPassword })` & `suspendDomainMail(domain)`

### B. Stripe Webhook Orchestrator (`/app/api/webhooks/stripe/route.ts`)
Verify `stripe-signature` on every request and handle:
* `checkout.session.completed`
* `invoice.paid`
* `invoice.payment_failed`
* `customer.subscription.deleted`

---

## 5. FRONTEND UX & COMPONENT ARCHITECTURE
* `/dashboard` (Overview)
* `/dashboard/apps` (Git-Push Hosting)
* `/dashboard/databases` (Managed Databases)
* `/dashboard/email` (Business Email)
* `/admin` (Internal Super-Admin Console)

---

## 6. PHASED BUILD EXECUTION STRATEGY
1. **Phase 1: Project Scaffolding & Control-Plane Auth**
2. **Phase 2: Stripe Subscription & Quota Engine**
3. **Phase 3: PaaS Adapter (Git Hosting & Databases)**
4. **Phase 4: White-Label Email & DNS Wizard**
5. **Phase 5: Super-Admin Panel & Security Hardening**

---

## 7. AGENT SKILLS & OPERATING RULES
* `white-label-security-guard`
* `paas-orchestrator`
* `stripe-lifecycle-sync`
