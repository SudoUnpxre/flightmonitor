import type { DealClassification, DealScoreResult, NormalizedFlightResult } from "@/types/flights";

/**
 * Deal Score (0–100) — pesos documentados:
 * - vs preço médio histórico ........ 30
 * - proximidade do mínimo histórico . 25
 * - queda recente (%) ............... 15
 * - escalas ......................... 10
 * - duração relativa ................ 8
 * - bagagem inclusa ................. 7
 * - antecedência da viagem .......... 5
 */
export interface DealScoreInput {
  currentPrice: number;
  averagePrice: number | null;
  historicalLowestPrice: number | null;
  previousPrice: number | null;
  stops: number;
  durationMinutes: number | null;
  typicalDurationMinutes?: number | null;
  baggageIncluded: boolean | null;
  departureDate: string;
  now?: Date;
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function classify(score: number): DealClassification {
  if (score <= 30) return "POOR";
  if (score <= 50) return "AVERAGE";
  if (score <= 70) return "GOOD";
  if (score <= 85) return "VERY_GOOD";
  return "EXCELLENT";
}

export function calculateDealScore(input: DealScoreInput): DealScoreResult {
  const breakdown: Record<string, number> = {};

  // vs média (até 30): quanto menor que a média, melhor
  if (input.averagePrice && input.averagePrice > 0) {
    const ratio = input.currentPrice / input.averagePrice;
    if (ratio <= 0.7) breakdown.vsAverage = 30;
    else if (ratio <= 0.85) breakdown.vsAverage = 24;
    else if (ratio <= 0.95) breakdown.vsAverage = 18;
    else if (ratio <= 1.05) breakdown.vsAverage = 12;
    else if (ratio <= 1.2) breakdown.vsAverage = 6;
    else breakdown.vsAverage = 0;
  } else {
    breakdown.vsAverage = 12;
  }

  // vs mínimo histórico (até 25)
  if (input.historicalLowestPrice && input.historicalLowestPrice > 0) {
    const gap =
      (input.currentPrice - input.historicalLowestPrice) / input.historicalLowestPrice;
    if (gap <= 0) breakdown.vsLowest = 25;
    else if (gap <= 0.05) breakdown.vsLowest = 22;
    else if (gap <= 0.1) breakdown.vsLowest = 18;
    else if (gap <= 0.2) breakdown.vsLowest = 12;
    else if (gap <= 0.35) breakdown.vsLowest = 6;
    else breakdown.vsLowest = 0;
  } else {
    breakdown.vsLowest = 10;
  }

  // queda recente (até 15)
  if (input.previousPrice && input.previousPrice > 0) {
    const drop = (input.previousPrice - input.currentPrice) / input.previousPrice;
    if (drop >= 0.25) breakdown.recentDrop = 15;
    else if (drop >= 0.15) breakdown.recentDrop = 12;
    else if (drop >= 0.1) breakdown.recentDrop = 9;
    else if (drop >= 0.05) breakdown.recentDrop = 5;
    else if (drop > 0) breakdown.recentDrop = 2;
    else breakdown.recentDrop = 0;
  } else {
    breakdown.recentDrop = 5;
  }

  // escalas (até 10)
  if (input.stops === 0) breakdown.stops = 10;
  else if (input.stops === 1) breakdown.stops = 5;
  else breakdown.stops = 1;

  // duração (até 8)
  const typical = input.typicalDurationMinutes ?? input.durationMinutes;
  if (input.durationMinutes && typical) {
    const ratio = input.durationMinutes / typical;
    if (ratio <= 1.05) breakdown.duration = 8;
    else if (ratio <= 1.25) breakdown.duration = 5;
    else if (ratio <= 1.5) breakdown.duration = 2;
    else breakdown.duration = 0;
  } else {
    breakdown.duration = 4;
  }

  // bagagem (até 7)
  if (input.baggageIncluded === true) breakdown.baggage = 7;
  else if (input.baggageIncluded === false) breakdown.baggage = 2;
  else breakdown.baggage = 3;

  // antecedência (até 5) — sweet spot 30–90 dias
  const now = input.now ?? new Date();
  const dep = new Date(`${input.departureDate}T12:00:00Z`);
  const days = Math.floor((dep.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (days >= 30 && days <= 90) breakdown.leadTime = 5;
  else if (days >= 14 && days < 30) breakdown.leadTime = 3;
  else if (days > 90 && days <= 180) breakdown.leadTime = 4;
  else breakdown.leadTime = 1;

  const score = clamp(
    Object.values(breakdown).reduce((sum, v) => sum + v, 0),
  );

  return {
    score,
    classification: classify(score),
    breakdown,
  };
}

export function scoreFromOffer(
  offer: NormalizedFlightResult,
  stats: {
    averagePrice: number | null;
    historicalLowestPrice: number | null;
    previousPrice: number | null;
  },
): DealScoreResult {
  const price = offer.totalPrice ?? offer.price;
  if (price === null) {
    return { score: 0, classification: "POOR", breakdown: {} };
  }
  return calculateDealScore({
    currentPrice: price,
    averagePrice: stats.averagePrice,
    historicalLowestPrice: stats.historicalLowestPrice,
    previousPrice: stats.previousPrice,
    stops: offer.stops,
    durationMinutes: offer.durationMinutes,
    baggageIncluded: offer.baggageIncluded,
    departureDate: offer.departureDateTime.slice(0, 10),
  });
}
