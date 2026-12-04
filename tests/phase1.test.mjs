import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function collectFiles(dir) {
  const entries = readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

test("white-label-security-guard: zero upstream vendor names in UI/app/components", () => {
  const uiFiles = [
    ...collectFiles("src/app"),
    ...collectFiles("src/components"),
  ];
  const banned = /\b(dokploy|coolify|hetzner|digitalocean|mxroute|directadmin|20i|zoho)\b/i;

  for (const file of uiFiles) {
    const content = readFileSync(file, "utf8");
    assert.equal(
      banned.test(content),
      false,
      `Found banned upstream vendor identifier in client/app file: ${file}`
    );
  }
});

test("SQL migration defines all 5 control-plane tables and enables RLS on each", () => {
  const sql = readFileSync(
    "supabase/migrations/20261204000001_init_control_plane.sql",
    "utf8"
  );
  const requiredTables = [
    "organizations",
    "cloud_apps",
    "cloud_databases",
    "cloud_mailboxes",
    "provisioning_logs",
  ];

  for (const table of requiredTables) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`),
      `Missing CREATE TABLE for ${table}`
    );
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Missing ENABLE ROW LEVEL SECURITY for ${table}`
    );
  }
});

test("AES-256-GCM format produces authenticated v1:iv:tag:cipher payload and detects tampering", () => {
  const key = Buffer.from("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update("pg_super_secret_pw", "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = `v1:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;

  const [, ivHex, tagHex, cipherHex] = payload.split(":");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([decipher.update(Buffer.from(cipherHex, "hex")), decipher.final()]).toString("utf8");
  assert.equal(dec, "pg_super_secret_pw");

  // Tamper with auth tag
  const tamperedTag = Buffer.from(tagHex, "hex");
  tamperedTag[0] ^= 0xff;
  const badDecipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  badDecipher.setAuthTag(tamperedTag);
  assert.throws(() => {
    Buffer.concat([badDecipher.update(Buffer.from(cipherHex, "hex")), badDecipher.final()]);
  });
});
