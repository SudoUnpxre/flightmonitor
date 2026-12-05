import { describe, expect, it } from "vitest";
import {
  buildBestPricesGuide,
  type OfferForBestPrices,
} from "@/modules/flights/best-prices";

function offer(
  partial: Partial<OfferForBestPrices> & {
    id: string;
    providerSlug: string;
    totalPrice: number;
    flightId: string;
  },
): OfferForBestPrices {
  return {
    dealScore: 70,
    bookingUrl: null,
    expiresAt: null,
    collectedAt: new Date("2026-12-05T12:00:00Z"),
    sourceCount: 1,
    isBestPrice: false,
    baggageIncluded: true,
    ...partial,
    flight: {
      id: partial.flightId,
      airline: "LATAM",
      flightNumber: "LA3350",
      departureDateTime: new Date("2026-12-20T10:00:00Z"),
      durationMinutes: 120,
      stops: 0,
      ...partial.flight,
    },
  };
}

describe("buildBestPricesGuide", () => {
  it("ranks providers and compares the same flight across sites", () => {
    const guide = buildBestPricesGuide([
      offer({
        id: "1",
        providerSlug: "duffel",
        totalPrice: 900,
        flightId: "f1",
      }),
      offer({
        id: "2",
        providerSlug: "mock",
        totalPrice: 850,
        flightId: "f1",
      }),
      offer({
        id: "3",
        providerSlug: "duffel",
        totalPrice: 1100,
        flightId: "f2",
        flight: {
          id: "f2",
          airline: "GOL",
          flightNumber: "G31234",
          departureDateTime: new Date("2026-12-20T14:00:00Z"),
          durationMinutes: 180,
          stops: 1,
        },
      }),
    ]);

    expect(guide.absoluteBest?.id).toBe("2");
    expect(guide.providerLeaderboard[0]?.providerSlug).toBe("mock");
    expect(guide.providerLeaderboard[0]?.bestPrice).toBe(850);
    expect(guide.flightComparisons[0]?.sourceCount).toBe(2);
    expect(guide.flightComparisons[0]?.byProvider.map((p) => p.providerSlug)).toEqual([
      "mock",
      "duffel",
    ]);
    expect(guide.flightComparisons[0]?.byProvider[1]?.deltaVsBest).toBe(50);
  });

  it("returns empty guide when there are no priced offers", () => {
    const guide = buildBestPricesGuide([]);
    expect(guide.offerCount).toBe(0);
    expect(guide.absoluteBest).toBeNull();
    expect(guide.providerLeaderboard).toEqual([]);
  });
});
