export class NonRetryableProviderError extends Error {
  readonly providerId: string;
  readonly statusCode?: number;

  constructor(providerId: string, message: string, statusCode?: number) {
    super(message);
    this.name = "NonRetryableProviderError";
    this.providerId = providerId;
    this.statusCode = statusCode;
  }
}

export class RetryableProviderError extends Error {
  readonly providerId: string;
  readonly statusCode?: number;

  constructor(providerId: string, message: string, statusCode?: number) {
    super(message);
    this.name = "RetryableProviderError";
    this.providerId = providerId;
    this.statusCode = statusCode;
  }
}

export function isNonRetryableError(error: unknown): boolean {
  if (error instanceof NonRetryableProviderError) return true;
  if (error instanceof RetryableProviderError) return false;
  if (error && typeof error === "object" && "statusCode" in error) {
    const code = Number((error as { statusCode?: number }).statusCode);
    return code === 400 || code === 401 || code === 403 || code === 404;
  }
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return (
    message.includes("401") ||
    message.includes("403") ||
    message.includes("invalid api key") ||
    message.includes("unauthorized") ||
    message.includes("forbidden")
  );
}
