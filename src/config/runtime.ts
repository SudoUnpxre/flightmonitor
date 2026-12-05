import { isDuffelEnabled, getDuffelToken } from "@/providers/duffel/client";

/** Floor absoluto (minutos) para qualquer monitoramento recorrente. */
export const MIN_MONITORING_INTERVAL_MINUTES = 5;

/** Default de produto. */
export const DEFAULT_MONITORING_INTERVAL_MINUTES = 30;

/** Recomendado quando Duffel live está ativo (rate limit ~10/60s). */
export const RECOMMENDED_DUFFEL_MONITORING_INTERVAL_MINUTES = 30;

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isDuffelLiveConfigured(): boolean {
  return isDuffelEnabled() && Boolean(getDuffelToken());
}

/**
 * Garante intervalo mínimo. Em produção com Duffel live, eleva o piso
 * para o recomendado (30) se MONITORING_MIN_INTERVAL_MINUTES não estiver setado.
 */
export function getMonitoringFloorMinutes(): number {
  const fromEnv = Number(process.env.MONITORING_MIN_INTERVAL_MINUTES);
  if (Number.isFinite(fromEnv) && fromEnv >= MIN_MONITORING_INTERVAL_MINUTES) {
    return Math.floor(fromEnv);
  }
  if (isProductionRuntime() && isDuffelLiveConfigured()) {
    return RECOMMENDED_DUFFEL_MONITORING_INTERVAL_MINUTES;
  }
  return MIN_MONITORING_INTERVAL_MINUTES;
}

export function clampMonitoringIntervalMinutes(minutes: number): number {
  const floor = getMonitoringFloorMinutes();
  const n = Number.isFinite(minutes) ? Math.floor(minutes) : DEFAULT_MONITORING_INTERVAL_MINUTES;
  return Math.max(floor, n);
}

/** Fixture offline é só DEBUG — proibido em produção. */
export function assertDuffelFixtureAllowed(): void {
  if (isProductionRuntime() && process.env.DUFFEL_USE_FIXTURE === "true") {
    throw new Error("DUFFEL_USE_FIXTURE is forbidden when NODE_ENV=production");
  }
}

export type ProductionReadiness = {
  ready: boolean;
  waitingForToken: boolean;
  blockers: string[];
  warnings: string[];
};

export function evaluateProductionReadiness(): ProductionReadiness {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (!process.env.DATABASE_URL?.trim()) {
    blockers.push("DATABASE_URL missing");
  }
  if (!process.env.REDIS_URL?.trim()) {
    blockers.push("REDIS_URL missing");
  }
  const authSecret = process.env.AUTH_SECRET?.trim() ?? "";
  if (!authSecret || authSecret.includes("change-me") || authSecret.length < 32) {
    blockers.push("AUTH_SECRET must be a strong secret (≥32 chars, not the example)");
  }
  if (!process.env.AUTH_URL?.trim() && !process.env.NEXTAUTH_URL?.trim()) {
    warnings.push("AUTH_URL / NEXTAUTH_URL not set");
  }

  if (process.env.DEBUG === "true" && isProductionRuntime()) {
    blockers.push("DEBUG=true is not allowed in production");
  }
  if (process.env.DUFFEL_USE_FIXTURE === "true" && isProductionRuntime()) {
    blockers.push("DUFFEL_USE_FIXTURE=true is not allowed in production");
  }
  if (process.env.DEBUG_NOTIFICATION_MODE === "true" && isProductionRuntime()) {
    warnings.push("DEBUG_NOTIFICATION_MODE=true — emails will not be sent");
  }

  const waitingForToken = !isDuffelLiveConfigured();
  if (waitingForToken) {
    warnings.push(
      "Duffel live not configured (set DUFFEL_ENABLED=true and DUFFEL_API_TOKEN) — mock/stubs still work",
    );
  } else if (process.env.DUFFEL_ENVIRONMENT === "test" && isProductionRuntime()) {
    warnings.push("DUFFEL_ENVIRONMENT=test while NODE_ENV=production — confirm you intend test token");
  }

  if (!process.env.SMTP_HOST?.trim() && isProductionRuntime()) {
    warnings.push("SMTP not configured — email alerts disabled until SMTP_* is set");
  }

  return {
    ready: blockers.length === 0,
    waitingForToken,
    blockers,
    warnings,
  };
}
