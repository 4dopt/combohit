import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const VERSION_PREFIX = "v1";

function getMasterKey(): Buffer {
  const rawKey = process.env.ENCRYPTION_MASTER_KEY;
  if (!rawKey) {
    if (process.env.NODE_ENV !== "production") {
      return createHash("sha256")
        .update("local-dev-ephemeral-master-key-do-not-use-in-prod")
        .digest();
    }
    throw new Error("Server encryption configuration is missing.");
  }

  // Support 64-char hex (32 bytes) or base64-encoded 32-byte key
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }

  const base64Buf = Buffer.from(rawKey, "base64");
  if (base64Buf.length === KEY_BYTES) {
    return base64Buf;
  }

  throw new Error(
    "ENCRYPTION_MASTER_KEY must be a 32-byte key encoded as 64 hex characters or base64."
  );
}

/**
 * Encrypts sensitive credentials (database passwords, SMTP secrets) at rest
 * using AES-256-GCM before storing in Supabase (`white-label-security-guard` Rule 3).
 */
export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    VERSION_PREFIX,
    iv.toString("hex"),
    authTag.toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

/**
 * Decrypts an AES-256-GCM payload strictly on the server on authorized demand.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Invalid encrypted credential format.");
  }

  const [, ivHex, tagHex, cipherHex] = parts;
  const key = getMasterKey();
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
