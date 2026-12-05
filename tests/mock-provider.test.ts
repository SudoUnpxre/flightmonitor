import { describe, expect, it } from "vitest";
import { mockFlightProvider } from "@/providers/mock";

describe("MockFlightProvider", () => {
  it("returns realistic cash offers for GYN-GRU", async () => {
    const results = await mockFlightProvider.search({
      origin: "GYN",
      destination: "GRU",
      departureDate: "2027-02-10",
      returnDate: "2027-02-20",
      adults: 1,
      children: 0,
      infants: 0,
      cabinClass: "ECONOMY",
      directOnly: false,
      checkedBaggage: false,
      currency: "BRL",
    });

    expect(results.length).toBeGreaterThanOrEqual(3);
    expect(results.every((r) => r.priceType === "CASH")).toBe(true);
    expect(results.every((r) => r.totalPrice != null && r.totalPrice > 0)).toBe(true);
    expect(results.some((r) => r.airline === "LATAM")).toBe(true);
  });

  it("reports healthy status", async () => {
    const health = await mockFlightProvider.healthCheck();
    expect(health.status).toBe("AVAILABLE");
  });
});
