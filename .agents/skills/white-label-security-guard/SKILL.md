---
name: white-label-security-guard
description: Enforces credential sanitization, upstream vendor brand masking, and AES-256-GCM encryption at rest across all backend adapters, logs, and client responses.
---

# White-Label Security Guard

## Rules
1. **Credential Sanitization:** Upstream APIs (Dokploy/Coolify) return plaintext database and root passwords in project inspection responses. NEVER log raw upstream JSON responses to console, error trackers, or `provisioning_logs`. Extract only required IDs/fields and discard the payload immediately.
2. **Brand Masking:** Never expose upstream vendor names (Hetzner, Dokploy, Coolify, MXroute, DirectAdmin, 20i, Zoho) or raw upstream IP addresses in UI copy, error messages, or API responses sent to the browser. Always map errors to clean white-label messages and masked hostnames (`edge.yourcloudbrand.com`, `db.yourcloudbrand.com`, `mail.yourcloudbrand.com`, `webmail.yourcloudbrand.com`).
3. **Encryption at Rest:** Encrypt all database passwords and SMTP credentials using Node `crypto` (`aes-256-gcm`) with a server-side `ENCRYPTION_MASTER_KEY` before inserting into Supabase. Store IV and auth tag alongside ciphertext (`v1:<iv_hex>:<tag_hex>:<cipher_hex>`) and decrypt strictly on the server when explicitly requested by an authorized organization owner.
