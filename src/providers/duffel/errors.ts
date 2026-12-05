import { NonRetryableProviderError, RetryableProviderError } from "@/lib/errors";
import type { DuffelErrorBody } from "@/providers/duffel/types";

const PROVIDER_ID = "duffel";

export function mapDuffelHttpError(
  status: number,
  body: DuffelErrorBody | null,
): Error {
  const detail =
    body?.errors?.map((e) => e.message ?? e.title ?? e.code).filter(Boolean).join("; ") ||
    `HTTP ${status}`;

  // Never include request headers / token material.
  switch (status) {
    case 400:
    case 422:
      return new NonRetryableProviderError(
        PROVIDER_ID,
        `Duffel validation error: ${detail}`,
        status,
      );
    case 401:
      return new NonRetryableProviderError(
        PROVIDER_ID,
        "Duffel authentication failed (invalid or missing token)",
        401,
      );
    case 403:
      return new NonRetryableProviderError(
        PROVIDER_ID,
        "Duffel access forbidden",
        403,
      );
    case 404:
      return new NonRetryableProviderError(PROVIDER_ID, `Duffel not found: ${detail}`, 404);
    case 429:
      return new RetryableProviderError(
        PROVIDER_ID,
        `Duffel rate limit exceeded: ${detail}`,
        429,
      );
    default:
      if (status >= 500) {
        return new RetryableProviderError(
          PROVIDER_ID,
          `Duffel server error: ${detail}`,
          status,
        );
      }
      return new NonRetryableProviderError(
        PROVIDER_ID,
        `Duffel unexpected error: ${detail}`,
        status,
      );
  }
}

export class DuffelConfigError extends NonRetryableProviderError {
  constructor(message: string) {
    super(PROVIDER_ID, message, 400);
    this.name = "DuffelConfigError";
  }
}

export class DuffelValidationError extends NonRetryableProviderError {
  constructor(message: string) {
    super(PROVIDER_ID, message, 400);
    this.name = "DuffelValidationError";
  }
}
