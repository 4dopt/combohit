import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Fast in-memory sliding fixed-window rate limiter.
 */
export function checkRateLimit(
  key: string,
  limit = 15,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: limit - existing.count,
    retryAfterSec: 0,
  };
}

/**
 * Serverless-safe persistent rate limiter backed by `provisioning_logs` window counts
 * when Supabase service-role credentials are active (survives Netlify Function cold starts).
 */
export async function checkPersistentRateLimit(input: {
  key: string;
  orgId: string;
  actions: string[];
  limit?: number;
  windowMs?: number;
}): Promise<RateLimitResult> {
  const limit = input.limit ?? 15;
  const windowMs = input.windowMs ?? 60_000;

  const localResult = checkRateLimit(input.key, limit, windowMs);
  if (!localResult.allowed) {
    return localResult;
  }

  const admin = createServiceRoleClient();
  if (!admin || input.actions.length === 0) {
    return localResult;
  }

  try {
    const windowStartIso = new Date(Date.now() - windowMs).toISOString();
    const { count } = await admin
      .from("provisioning_logs")
      .select("id", { count: "exact", head: true })
      .eq("org_id", input.orgId)
      .in("action", input.actions)
      .gte("created_at", windowStartIso);

    const observed = count ?? 0;
    if (observed >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - observed - 1),
      retryAfterSec: 0,
    };
  } catch {
    return localResult;
  }
}
