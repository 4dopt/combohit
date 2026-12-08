# Shipbase — Managed Cloud, PostgreSQL & Business Email Portal

Multi-tenant SaaS control plane (`https://shipbase.me`) built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn/UI**, **Stripe**, and **Supabase Auth + PostgreSQL Row-Level Security** in a crisp **Netlify + Resend** developer studio aesthetic.

## Completed Milestones
- [x] **Phase 1: Project Scaffolding & Control-Plane Auth** (Supabase SSR, PKCE callback, password recovery flow, strict RLS, billing-column trigger protection, Sandbox auth fallback)
- [x] **Phase 2: Stripe Subscription & Quota Engine** (`/dashboard/billing`, Checkout & Portal endpoints, raw-body `/api/webhooks/stripe` with `customer.subscription.updated` plan switches, idempotency & 7-day graceful suspension)
- [x] **Phase 3: PaaS Adapter — Git Hosting & Databases** (`paasAdapter.ts`, private Git deploy-token support, HMAC Git-push auto-deploy webhooks `/api/webhooks/git/[id]`, live sanitized build logs `/api/apps/[id]/logs`, AES-256-GCM database credential encryption & on-demand reveal)
- [x] **Phase 4: White-Label Email & DNS Wizard** (`emailAdapter.ts`, live upstream DKIM public key lookup, Resend-style SPF/DKIM/DMARC table, live Node `dns.promises` propagation checker, mailbox & password manager)
- [x] **Phase 5: Super-Admin Panel & Security Hardening** (`/admin` 1-click agency retainer onboarding, lifecycle overrides, Supabase-backed persistent serverless rate limiting, Netlify daily scheduled grace-period cron `0 3 * * *`, and 14 automated security tests)

## Live Console Routes (`npm run dev`)
- `/` — Shipbase landing showcase with live deploy terminal & DNS preview
- `/login` / `/signup` / `/forgot-password` / `/reset-password` — Supabase SSR authentication & password recovery
- `/dashboard` — Workspace telemetry, quota meters, production sites, audit stream, and quick-copy DNS
- `/dashboard/apps` — Git deployments, live sanitized build logs, GitHub/GitLab auto-deploy webhooks, private repo token support, and encrypted env-var modal
- `/dashboard/databases` — Isolated PostgreSQL 16 instances with Connection URI / `.env` / `psql` tabs and server-side AES-256-GCM reveal
- `/dashboard/email` — Domain DNS verifier (live `dns.promises` + DKIM public-key verification) & mailbox manager
- `/dashboard/billing` — Plan switcher (`Launch`, `Scale`, `Dedicated`) & Stripe Customer Portal
- `/admin` — Internal agency Super-Admin console
