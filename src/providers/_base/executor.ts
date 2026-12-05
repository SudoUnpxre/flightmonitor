import pLimit from "p-limit";
import { isNonRetryableError, NonRetryableProviderError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import {
  ProviderNotConfiguredError,
  ProviderTimeoutError,
  type FlightSearchProvider,
} from "@/providers/_base/types";
import type { FlightSearchRequest, NormalizedFlightResult } from "@/types/flights";

export interface ProviderExecutionResult {
  providerId: string;
  providerName: string;
  status: "SUCCESS" | "FAILED" | "TIMEOUT" | "SKIPPED";
  durationMs: number;
  results: NormalizedFlightResult[];
  errorMessage?: string;
  attempts?: number;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  providerId: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new ProviderTimeoutError(providerId, timeoutMs)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function searchWithRetry(
  provider: FlightSearchProvider,
  request: FlightSearchRequest,
  timeoutMs: number,
  maxAttempts = 3,
): Promise<{ results: NormalizedFlightResult[]; attempts: number }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      logger.debug("provider_attempt", {
        stage: "PROVIDER",
        provider: provider.id,
        attempt,
      });
      const results = await withTimeout(provider.search(request), timeoutMs, provider.id);
      return { results, attempts: attempt };
    } catch (error) {
      lastError = error;
      if (error instanceof ProviderNotConfiguredError) {
        throw error;
      }
      // Timeout: uma tentativa adicional no máximo (já contada); não estourar 3x o timeout
      if (error instanceof ProviderTimeoutError) {
        logger.warn("provider_timeout_no_full_retry", {
          stage: "PROVIDER",
          provider: provider.id,
          attempt,
        });
        throw error;
      }
      if (error instanceof NonRetryableProviderError || isNonRetryableError(error)) {
        logger.warn("provider_non_retryable", {
          stage: "PROVIDER",
          provider: provider.id,
          attempt,
          message: error instanceof Error ? error.message : "unknown",
        });
        throw error;
      }
      if (attempt < maxAttempts) {
        const backoff = Math.min(1000 * 2 ** (attempt - 1), 8000);
        logger.warn("provider_retry", {
          stage: "PROVIDER",
          provider: provider.id,
          attempt,
          backoffMs: backoff,
        });
        await sleep(backoff);
      }
    }
  }
  throw lastError;
}

export async function executeProvidersInParallel(
  providers: FlightSearchProvider[],
  request: FlightSearchRequest,
  options?: { concurrency?: number; timeoutMs?: number },
): Promise<ProviderExecutionResult[]> {
  const concurrency = options?.concurrency ?? Number(process.env.PROVIDER_MAX_CONCURRENCY ?? 5);
  const defaultTimeoutMs = options?.timeoutMs ?? Number(process.env.PROVIDER_TIMEOUT_MS ?? 30000);
  const limit = pLimit(concurrency);

  return Promise.all(
    providers.map((provider) =>
      limit(async (): Promise<ProviderExecutionResult> => {
        const started = Date.now();
        if (provider.status === "NOT_CONFIGURED" || provider.status === "UNAVAILABLE") {
          return {
            providerId: provider.id,
            providerName: provider.name,
            status: "SKIPPED",
            durationMs: 0,
            results: [],
            errorMessage: `Provider ${provider.id} status=${provider.status}`,
          };
        }

        const timeoutMs =
          provider.id === "duffel"
            ? Number(process.env.DUFFEL_TIMEOUT_MS ?? defaultTimeoutMs)
            : defaultTimeoutMs;

        try {
          const { results, attempts } = await searchWithRetry(provider, request, timeoutMs);
          logger.info("provider_success", {
            stage: "PROVIDER",
            provider: provider.id,
            results: results.length,
            durationMs: Date.now() - started,
            attempts,
          });
          return {
            providerId: provider.id,
            providerName: provider.name,
            status: "SUCCESS",
            durationMs: Date.now() - started,
            results,
            attempts,
          };
        } catch (error) {
          const durationMs = Date.now() - started;
          if (error instanceof ProviderTimeoutError) {
            return {
              providerId: provider.id,
              providerName: provider.name,
              status: "TIMEOUT",
              durationMs,
              results: [],
              errorMessage: error.message,
            };
          }
          if (error instanceof ProviderNotConfiguredError) {
            return {
              providerId: provider.id,
              providerName: provider.name,
              status: "SKIPPED",
              durationMs,
              results: [],
              errorMessage: error.message,
            };
          }
          return {
            providerId: provider.id,
            providerName: provider.name,
            status: "FAILED",
            durationMs,
            results: [],
            errorMessage: error instanceof Error ? error.message : "Unknown error",
          };
        }
      }),
    ),
  );
}
