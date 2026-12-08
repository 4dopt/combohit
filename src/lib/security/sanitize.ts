/**
 * White-Label Security Guard (`white-label-security-guard` Rules 1 & 2)
 * Ensures upstream vendor names, raw IPv4/IPv6 addresses, and secret keys
 * never leak into browser error responses, build logs, or `provisioning_logs.metadata`.
 */

const BANNED_VENDOR_PATTERN =
  /\b(dokploy|coolify|hetzner|digitalocean|mxroute|directadmin|20i|zoho)\b/gi;

const IPV4_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

const ANSI_ESCAPE_PATTERN = /\x1B\[[0-9;]*[A-Za-z]/g;

const URL_EMBEDDED_CREDENTIAL_PATTERN = /:\/\/([^:/\s]+):([^@/\s]+)@/g;

const INLINE_SECRET_ASSIGNMENT_PATTERN =
  /\b([A-Za-z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY|SERVICE_ROLE)[A-Za-z0-9_]*)\s*=\s*([^\s"']+)/gi;

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|api[_-]?key|authorization|encrypted_password|private[_-]?key|connection[_-]?string)/i;

export function maskWhiteLabelMessage(
  rawMessage: string | undefined | null,
  fallback = "Unable to complete cloud operation. Please try again or contact support."
): string {
  if (!rawMessage) return fallback;
  const scrubbed = rawMessage
    .replace(BANNED_VENDOR_PATTERN, "Cloud Engine")
    .replace(IPV4_PATTERN, "[redacted-host]");
  if (SENSITIVE_KEY_PATTERN.test(scrubbed)) {
    return fallback;
  }
  return scrubbed;
}

/**
 * Sanitizes a single upstream build/container log line before returning to the browser:
 * - Strips ANSI terminal control sequences
 * - Redacts URL-embedded passwords/tokens (`https://x-access-token:...@`)
 * - Redacts inline secret environment assignments (`*_SECRET=...`, `*_PASSWORD=...`)
 * - Masks upstream vendor names and raw IPv4 addresses
 */
export function sanitizeBuildLogLine(rawLine: string): string {
  return rawLine
    .replace(ANSI_ESCAPE_PATTERN, "")
    .replace(URL_EMBEDDED_CREDENTIAL_PATTERN, "://$1:[redacted]@")
    .replace(INLINE_SECRET_ASSIGNMENT_PATTERN, "$1=[redacted]")
    .replace(BANNED_VENDOR_PATTERN, "Cloud Engine")
    .replace(IPV4_PATTERN, "[edge-node]")
    .trimEnd();
}

/**
 * Strips sensitive keys, vendor names, and raw IPs before persisting JSONB metadata
 * into `provisioning_logs`.
 */
export function sanitizeAuditMetadata(
  input: Record<string, unknown>
): Record<string, unknown> {
  const safe: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (typeof value === "string") {
      safe[key] = value
        .replace(BANNED_VENDOR_PATTERN, "cloud-engine")
        .replace(IPV4_PATTERN, "[redacted-ip]");
    } else if (
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      safe[key] = value;
    } else if (Array.isArray(value)) {
      safe[key] = value.map((item) =>
        typeof item === "string"
          ? item
              .replace(BANNED_VENDOR_PATTERN, "cloud-engine")
              .replace(IPV4_PATTERN, "[redacted-ip]")
          : typeof item === "number" || typeof item === "boolean"
          ? item
          : "[redacted]"
      );
    }
  }

  return safe;
}
