import { describe, expect, it } from "vitest";
import { evaluateAlerts, isInCooldown } from "@/modules/monitoring/alerts";

describe("evaluateAlerts", () => {
  it("detects new historical low and target price", () => {
    const alerts = evaluateAlerts({
      searchId: "s1",
      currentPrice: 999,
      previousPrice: 1490,
      targetPrice: 1000,
      averagePrice: 1300,
      historicalLowestPrice: 1350,
      dealScore: { score: 92, classification: "EXCELLENT", breakdown: {} },
      providerSlug: "mock",
      origin: "GYN",
      destination: "GRU",
      rules: {
        dropPercent20: true,
        belowTarget: true,
        newHistoricalLow: true,
        dealScoreAbove90: true,
      },
      dayBucket: "2026-12-05",
    });

    const types = alerts.map((a) => a.type);
    expect(types).toContain("NEW_HISTORICAL_LOW");
    expect(types).toContain("PRICE_BELOW_TARGET");
    expect(types).toContain("PRICE_DROP_PERCENTAGE");
    expect(types).toContain("DEAL_SCORE_ABOVE");
  });
});

describe("isInCooldown", () => {
  it("blocks alerts inside cooldown window", () => {
    const last = new Date("2026-12-05T12:00:00Z");
    const now = new Date("2026-12-05T13:00:00Z");
    expect(isInCooldown(last, 120, now)).toBe(true);
    expect(isInCooldown(last, 30, now)).toBe(false);
  });
});
