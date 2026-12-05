import { getRedis } from "@/infrastructure/redis/client";
import { logger } from "@/lib/logger";
import { RetryableProviderError } from "@/lib/errors";
import { mapDuffelHttpError } from "@/providers/duffel/errors";
import type {
  DuffelErrorBody,
  DuffelOfferRequestBody,
  DuffelOfferRequestResponse,
} from "@/providers/duffel/types";

export const DUFFEL_API_BASE = "https://api.duffel.com";
export const DUFFEL_VERSION = "v2";

export function isDuffelEnabled(): boolean {
  return process.env.DUFFEL_ENABLED === "true";
}

export function getDuffelToken(): string | null {
  const token = process.env.DUFFEL_API_TOKEN?.trim();
  return token ? token : null;
}

export function maskTokenPresent(token: string | null): string {
  if (!token) return "missing";
  if (token.length < 8) return "set(short)";
  return `set(…${token.slice(-4)})`;
}

export function getDuffelTimeoutMs(): number {
  return Number(process.env.DUFFEL_TIMEOUT_MS ?? process.env.PROVIDER_TIMEOUT_MS ?? 45_000);
}

export function getDuffelConcurrency(): number {
  return Number(process.env.DUFFEL_CONCURRENCY ?? 1);
}

/** Live search default documented by Duffel help: 10 req / 60s. */
export function getDuffelRateLimit(): number {
  return Number(process.env.DUFFEL_RATE_LIMIT ?? 10);
}

async function acquireRateLimitSlot(): Promise<void> {
  const limit = getDuffelRateLimit();
  if (!Number.isFinite(limit) || limit <= 0) return;

  try {
    const redis = getRedis();
    const key = "duffel:ratelimit:window";
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 60);
    }
    if (count > limit) {
      const ttl = await redis.ttl(key);
      throw new RetryableProviderError(
        "duffel",
        `Local Duffel rate limit (${limit}/60s) — retry after ~${Math.max(ttl, 1)}s`,
        429,
      );
    }
  } catch (error) {
    if (error instanceof RetryableProviderError) throw error;
    // Redis offline: do not block search; rely on Duffel 429 + executor retry.
    logger.warn("duffel_rate_limit_redis_unavailable", {
      stage: "DUFFEL",
      message: error instanceof Error ? error.message : "unknown",
    });
  }
}

export async function createOfferRequest(
  body: DuffelOfferRequestBody,
  options?: { signal?: AbortSignal; supplierTimeoutMs?: number },
): Promise<DuffelOfferRequestResponse> {
  const token = getDuffelToken();
  if (!token) {
    throw mapDuffelHttpError(401, {
      errors: [{ message: "DUFFEL_API_TOKEN not configured" }],
    });
  }

  await acquireRateLimitSlot();

  const supplierTimeout =
    options?.supplierTimeoutMs ??
    Math.min(Math.max(getDuffelTimeoutMs() - 5_000, 2_000), 60_000);

  const url = new URL(`${DUFFEL_API_BASE}/air/offer_requests`);
  url.searchParams.set("return_offers", "true");
  url.searchParams.set("supplier_timeout", String(supplierTimeout));

  const started = Date.now();
  logger.info("request sent", {
    stage: "DUFFEL",
    path: "/air/offer_requests",
    slices: body.data.slices.length,
    passengers: body.data.passengers.length,
    cabin: body.data.cabin_class,
    maxConnections: body.data.max_connections ?? null,
  });

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "Content-Type": "application/json",
        "Duffel-Version": DUFFEL_VERSION,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: options?.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "network failure";
    if (message.toLowerCase().includes("abort")) {
      throw new RetryableProviderError("duffel", `Duffel timeout after ${getDuffelTimeoutMs()}ms`, 408);
    }
    throw new RetryableProviderError("duffel", `Duffel network failure: ${message}`);
  }

  const durationMs = Date.now() - started;
  const text = await response.text();
  let parsed: DuffelOfferRequestResponse | DuffelErrorBody | null = null;
  try {
    parsed = text ? (JSON.parse(text) as DuffelOfferRequestResponse | DuffelErrorBody) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    logger.warn("response error", {
      stage: "DUFFEL",
      status: response.status,
      durationMs,
    });
    throw mapDuffelHttpError(response.status, parsed as DuffelErrorBody | null);
  }

  const data = parsed as DuffelOfferRequestResponse;
  const offersCount = data?.data?.offers?.length ?? 0;
  logger.info("response received", {
    stage: "DUFFEL",
    status: response.status,
    durationMs,
    offerRequestId: data?.data?.id,
    offers: offersCount,
    liveMode: data?.data?.live_mode ?? null,
  });

  return data;
}

export async function pingDuffelAuth(): Promise<{ ok: boolean; status: number; message: string }> {
  const token = getDuffelToken();
  if (!token) {
    return { ok: false, status: 0, message: "token missing" };
  }

  try {
    // Lightweight authenticated call — list airlines with tiny page if available,
    // else a deliberately invalid offer request is avoided; use GET places search? 
    // Official: GET /air/airlines requires auth. Use limit=1.
    const response = await fetch(`${DUFFEL_API_BASE}/air/airlines?limit=1`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Duffel-Version": DUFFEL_VERSION,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: response.status, message: "AUTHENTICATION_ERROR" };
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: `HTTP ${response.status}`,
      };
    }
    return { ok: true, status: response.status, message: "OK" };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : "network failure",
    };
  }
}
