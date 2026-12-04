---
name: stripe-lifecycle-sync
description: Enforces raw-body Stripe webhook signature verification, idempotent event processing, and graceful non-destructive suspension on payment failures.
---

# Stripe Lifecycle Sync

## Rules
1. **Webhook Verification:** Always read the raw request body (`await req.text()`) and validate `stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)` before parsing or acting on JSON payloads.
2. **Graceful Suspension:** Never hard-delete customer containers or databases immediately on a failed payment. Transition `subscription_status` to `past_due` first, emit a warning notification, suspend containers only after the 7-day grace period, and reserve destructive deletion strictly for manual admin confirmation or 30+ days post-cancellation.
