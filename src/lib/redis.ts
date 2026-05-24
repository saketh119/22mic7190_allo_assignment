import { Redis } from "@upstash/redis";

// Lazy singleton — only instantiated when first accessed
let _redis: Redis | null = null;

export function getRedis(): Redis {
  if (!_redis) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!url || !token) {
      throw new Error(
        "Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN environment variables."
      );
    }

    _redis = new Redis({ url, token });
  }

  return _redis;
}

// ──────────────────────────────────────────────────────────────────────────────
// Idempotency helpers
// ──────────────────────────────────────────────────────────────────────────────

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; // 24 hours

export interface IdempotencyRecord {
  statusCode: number;
  body: unknown;
}

/**
 * Returns a cached response if the idempotency key was already used.
 * Returns null if this is a fresh request.
 */
export async function getIdempotencyRecord(
  key: string
): Promise<IdempotencyRecord | null> {
  try {
    const redis = getRedis();
    const cached = await redis.get<IdempotencyRecord>(
      `idempotency:${key}`
    );
    return cached ?? null;
  } catch {
    // If Redis is unavailable, degrade gracefully — don't block the request
    console.warn("[idempotency] Redis unavailable, skipping cache check");
    return null;
  }
}

/**
 * Stores the response for an idempotency key with a 24-hour TTL.
 */
export async function setIdempotencyRecord(
  key: string,
  record: IdempotencyRecord
): Promise<void> {
  try {
    const redis = getRedis();
    await redis.set(`idempotency:${key}`, record, {
      ex: IDEMPOTENCY_TTL_SECONDS,
    });
  } catch {
    console.warn("[idempotency] Redis unavailable, skipping cache store");
  }
}
