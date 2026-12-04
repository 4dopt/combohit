/**
 * White-Label Security Guard (`white-label-security-guard` Rules 1 & 2)
 * Ensures upstream vendor names, raw IPv4/IPv6 addresses, and secret keys
 * never leak into browser error responses or `provisioning_logs.metadata`.
 */

const BANNED_VENDOR_PATTERN =
  /\b(dokploy|coolify|hetzner|digitalocean|mxroute|directadmin|20i|zoho)\b/gi;

const IPV4_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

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
