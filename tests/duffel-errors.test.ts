import { describe, expect, it } from "vitest";
import { NonRetryableProviderError, RetryableProviderError } from "@/lib/errors";
import { mapDuffelHttpError } from "@/providers/duffel/errors";

describe("mapDuffelHttpError", () => {
  it("maps 401 to NonRetryable AUTH", () => {
    const err = mapDuffelHttpError(401, { errors: [{ message: "Unauthorized" }] });
    expect(err).toBeInstanceOf(NonRetryableProviderError);
    expect((err as NonRetryableProviderError).statusCode).toBe(401);
    expect(err.message).not.toMatch(/Bearer|token_|sk_/i);
  });

  it("maps 403 to NonRetryable", () => {
    const err = mapDuffelHttpError(403, null);
    expect(err).toBeInstanceOf(NonRetryableProviderError);
  });

  it("maps 400 to NonRetryable validation", () => {
    const err = mapDuffelHttpError(400, {
      errors: [{ message: "invalid cabin_class" }],
    });
    expect(err).toBeInstanceOf(NonRetryableProviderError);
    expect(err.message).toContain("invalid cabin_class");
  });

  it("maps 429 to Retryable", () => {
    const err = mapDuffelHttpError(429, { errors: [{ type: "rate_limit_error" }] });
    expect(err).toBeInstanceOf(RetryableProviderError);
    expect((err as RetryableProviderError).statusCode).toBe(429);
  });

  it("maps 500 to Retryable", () => {
    const err = mapDuffelHttpError(500, { errors: [{ message: "boom" }] });
    expect(err).toBeInstanceOf(RetryableProviderError);
  });

  it("maps 404 to NonRetryable", () => {
    const err = mapDuffelHttpError(404, null);
    expect(err).toBeInstanceOf(NonRetryableProviderError);
  });
});
