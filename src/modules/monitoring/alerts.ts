import {
  DEFAULT_ALERT_RULES,
  type AlertRuleConfig,
  type DealScoreResult,
} from "@/types/flights";
import { createHash } from "crypto";

export type EvaluatedAlert =
  | {
      type: "ANY_DROP" | "PRICE_DROP_PERCENTAGE" | "PRICE_BELOW_TARGET" | "NEW_HISTORICAL_LOW" | "PRICE_BELOW_AVERAGE" | "DEAL_SCORE_ABOVE";
      title: string;
      message: string;
      previousPrice: number | null;
      currentPrice: number;
      dropPercent: number | null;
      dealScore: number | null;
      providerSlug: string | null;
      idempotencyKey: string;
    };

export interface AlertEvaluationInput {
  searchId: string;
  currentPrice: number;
  previousPrice: number | null;
  targetPrice: number | null;
  averagePrice: number | null;
  historicalLowestPrice: number | null;
  dealScore: DealScoreResult | null;
  providerSlug: string | null;
  origin: string;
  destination: string;
  rules?: Partial<AlertRuleConfig>;
  dayBucket?: string;
}

function mergeRules(partial?: Partial<AlertRuleConfig>): AlertRuleConfig {
  return { ...DEFAULT_ALERT_RULES, ...partial };
}

function idem(parts: string[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 40);
}

export function evaluateAlerts(input: AlertEvaluationInput): EvaluatedAlert[] {
  const rules = mergeRules(input.rules);
  const day = input.dayBucket ?? new Date().toISOString().slice(0, 10);
  const alerts: EvaluatedAlert[] = [];
  const dropPercent =
    input.previousPrice && input.previousPrice > 0
      ? ((input.previousPrice - input.currentPrice) / input.previousPrice) * 100
      : null;

  if (
    rules.anyDrop &&
    dropPercent !== null &&
    dropPercent > 0
  ) {
    alerts.push({
      type: "ANY_DROP",
      title: "Queda de preço detectada",
      message: `${input.origin} → ${input.destination}: caiu ${dropPercent.toFixed(1)}%`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "ANY_DROP", day, String(Math.floor(input.currentPrice))]),
    });
  }

  if (dropPercent !== null && dropPercent >= 20 && rules.dropPercent20) {
    alerts.push({
      type: "PRICE_DROP_PERCENTAGE",
      title: "Queda maior que 20%",
      message: `Preço caiu ${dropPercent.toFixed(2)}% (${input.previousPrice} → ${input.currentPrice})`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "DROP20", day, String(Math.floor(dropPercent))]),
    });
  } else if (dropPercent !== null && dropPercent >= 10 && rules.dropPercent10) {
    alerts.push({
      type: "PRICE_DROP_PERCENTAGE",
      title: "Queda maior que 10%",
      message: `Preço caiu ${dropPercent.toFixed(2)}% (${input.previousPrice} → ${input.currentPrice})`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "DROP10", day, String(Math.floor(dropPercent))]),
    });
  }

  if (
    rules.belowTarget &&
    input.targetPrice !== null &&
    input.currentPrice <= input.targetPrice
  ) {
    alerts.push({
      type: "PRICE_BELOW_TARGET",
      title: "Preço abaixo do alvo",
      message: `R$ ${input.currentPrice.toFixed(2)} ≤ alvo R$ ${input.targetPrice.toFixed(2)}`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "TARGET", day, String(Math.floor(input.currentPrice))]),
    });
  }

  if (
    rules.newHistoricalLow &&
    input.historicalLowestPrice !== null &&
    input.currentPrice < input.historicalLowestPrice
  ) {
    alerts.push({
      type: "NEW_HISTORICAL_LOW",
      title: "Novo menor preço encontrado!",
      message: `Novo mínimo: R$ ${input.currentPrice.toFixed(2)} (antes R$ ${input.historicalLowestPrice.toFixed(2)})`,
      previousPrice: input.historicalLowestPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "NEW_LOW", String(Math.floor(input.currentPrice))]),
    });
  }

  if (
    input.averagePrice !== null &&
    input.currentPrice < input.averagePrice * 0.9
  ) {
    alerts.push({
      type: "PRICE_BELOW_AVERAGE",
      title: "Abaixo da média histórica",
      message: `Atual R$ ${input.currentPrice.toFixed(2)} vs média R$ ${input.averagePrice.toFixed(2)}`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: input.dealScore?.score ?? null,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "BELOW_AVG", day, String(Math.floor(input.currentPrice))]),
    });
  }

  const score = input.dealScore?.score ?? null;
  if (score !== null && score >= 90 && rules.dealScoreAbove90) {
    alerts.push({
      type: "DEAL_SCORE_ABOVE",
      title: "Deal Score excelente (90+)",
      message: `Score ${score}/100 — oferta excelente em ${input.origin} → ${input.destination}`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: score,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "SCORE90", day, String(score)]),
    });
  } else if (score !== null && score >= 80 && rules.dealScoreAbove80) {
    alerts.push({
      type: "DEAL_SCORE_ABOVE",
      title: "Deal Score alto (80+)",
      message: `Score ${score}/100 — boa oportunidade`,
      previousPrice: input.previousPrice,
      currentPrice: input.currentPrice,
      dropPercent,
      dealScore: score,
      providerSlug: input.providerSlug,
      idempotencyKey: idem([input.searchId, "SCORE80", day, String(score)]),
    });
  }

  return alerts;
}

export function isInCooldown(
  lastAlertAt: Date | null,
  cooldownMinutes: number,
  now = new Date(),
): boolean {
  if (!lastAlertAt) return false;
  const elapsed = now.getTime() - lastAlertAt.getTime();
  return elapsed < cooldownMinutes * 60 * 1000;
}
