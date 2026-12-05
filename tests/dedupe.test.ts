import { describe, expect, it } from "vitest";
import { buildDedupeKey, deduplicateOffers, findBestOffer } from "@/modules/flights/dedupe";
import type { NormalizedFlightResult } from "@/types/flights";

function offer(partial: Partial<NormalizedFlightResult>): NormalizedFlightResult {
  return {
    provider: "mock",
    airline: "LATAM",
    flightNumber: "LA3000",
    operatingCarrier: null,
    origin: "GYN",
    destination: "GRU",
    departureDateTime: "2027-02-10T10:00:00.000Z",
    arrivalDateTime: "2027-02-10T12:00:00.000Z",
    returnDepartureDateTime: null,
    returnArrivalDateTime: null,
    durationMinutes: 120,
    stops: 0,
    cabinClass: "ECONOMY",
    baggageIncluded: false,
    price: 800,
    currency: "BRL",
    taxes: 100,
    fees: 50,
    baggagePrice: null,
    totalPrice: 950,
    awardMiles: null,
    awardTaxes: null,
    bookingUrl: null,
    collectedAt: new Date().toISOString(),
    expiresAt: null,
    fareClass: "Y",
    rawResponseHash: null,
    providerRequestId: null,
    providerResultId: null,
    priceType: "CASH",
    ...partial,
  };
}

describe("deduplicateOffers", () => {
  it("groups same flight across providers and keeps lowest price", () => {
    const groups = deduplicateOffers([
      offer({ provider: "mock", totalPrice: 950 }),
      offer({ provider: "skyscanner", totalPrice: 899 }),
      offer({ provider: "kayak", totalPrice: 920 }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].sourceCount).toBe(3);
    expect(groups[0].bestOffer.totalPrice).toBe(899);
  });

  it("keeps award and cash separate", () => {
    const groups = deduplicateOffers([
      offer({ totalPrice: 950 }),
      offer({
        priceType: "AWARD",
        totalPrice: null,
        awardMiles: 32000,
        awardTaxes: 89,
        price: null,
      }),
    ]);
    expect(groups).toHaveLength(2);
  });
});

describe("buildDedupeKey / findBestOffer", () => {
  it("builds stable keys", () => {
    const a = buildDedupeKey(offer({}));
    const b = buildDedupeKey(offer({ provider: "other" }));
    expect(a).toBe(b);
  });

  it("finds lowest price offer", () => {
    const best = findBestOffer([
      offer({ totalPrice: 1100 }),
      offer({ totalPrice: 870, flightNumber: "LA3001" }),
    ]);
    expect(best.lowestPrice?.totalPrice).toBe(870);
  });
});
