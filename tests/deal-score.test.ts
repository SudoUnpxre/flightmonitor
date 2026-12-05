import { describe, expect, it } from "vitest";
import { calculateDealScore } from "@/modules/pricing/deal-score";

describe("calculateDealScore", () => {
  it("classifies excellent deals highly", () => {
    const result = calculateDealScore({
      currentPrice: 800,
      averagePrice: 1300,
      historicalLowestPrice: 790,
      previousPrice: 1200,
      stops: 0,
      durationMinutes: 100,
      typicalDurationMinutes: 100,
      baggageIncluded: true,
      departureDate: "2027-03-15",
      now: new Date("2026-12-05T12:00:00Z"),
    });

    expect(result.score).toBeGreaterThanOrEqual(71);
    expect(["VERY_GOOD", "EXCELLENT"]).toContain(result.classification);
    expect(result.breakdown.vsAverage).toBeDefined();
  });

  it("penalizes expensive multi-stop offers", () => {
    const result = calculateDealScore({
      currentPrice: 1800,
      averagePrice: 1200,
      historicalLowestPrice: 900,
      previousPrice: 1700,
      stops: 2,
      durationMinutes: 400,
      typicalDurationMinutes: 120,
      baggageIncluded: false,
      departureDate: "2026-12-10",
      now: new Date("2026-12-05T12:00:00Z"),
    });

    expect(result.score).toBeLessThanOrEqual(50);
  });
});
