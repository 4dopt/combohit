# White-Label Managed Cloud, Database & Email Portal

Multi-tenant SaaS control plane (`app.yourcloudbrand.com`) built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn/UI**, **Stripe**, and **Supabase Auth + PostgreSQL Row-Level Security** in a crisp **Netlify + Resend** developer studio aesthetic.

## Completed Milestones
- [x] **Phase 1: Project Scaffolding & Control-Plane Auth** (Supabase SSR, PKCE callback, strict RLS, billing-column trigger protection, Sandbox auth fallback)
- [x] **Phase 2: Stripe Subscription & Quota Engine** (`/dashboard/billing`, Checkout & Portal endpoints, raw-body `/api/webhooks/stripe` with idempotency & 7-day graceful suspension)
- [x] **Phase 3: PaaS Adapter — Git Hosting & Databases** (`paasAdapter.ts`, Netlify-style build pipeline & terminal logs, AES-256-GCM database credential encryption & on-demand reveal)
- [x] **Phase 4: White-Label Email & DNS Wizard** (`emailAdapter.ts`, Resend-style SPF/DKIM/DMARC table, live Node `dns.promises` propagation checker, mailbox & password manager)
- [x] **Phase 5: Super-Admin Panel & Security Hardening** (`/admin` 1-click agency retainer onboarding, lifecycle overrides, rate limiting, and automated security tests)

## Live Console Routes (`npm run dev`)
- `/` — Landing showcase with live deploy terminal & DNS preview
- `/dashboard` — Workspace telemetry, quota meters, production sites, audit stream, and quick-copy DNS
- `/dashboard/apps` — Netlify-style Git deployments, expandable dark build logs, redeploy trigger, and env-var modal
- `/dashboard/databases` — Isolated PostgreSQL 16 instances with Connection URI / `.env` / `psql` tabs and server-side AES-256-GCM reveal
- `/dashboard/email` — Resend-style domain DNS verifier (live `dns.promises` lookup) & mailbox manager
- `/dashboard/billing` — Plan switcher (`Launch`, `Scale`, `Dedicated`) & Stripe Customer Portal
- `/admin` — Internal agency Super-Admin console
