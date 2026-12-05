import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { executeProvidersInParallel } from "@/providers/_base/executor";
import { resetProviderRegistryCache, getProviderById } from "@/providers/_base/registry";
import type { FlightSearchRequest } from "@/types/flights";

const request: FlightSearchRequest = {
  origin: "GYN",
  destination: "GRU",
  departureDate: "2027-02-10",
  returnDate: null,
  adults: 1,
  children: 0,
  infants: 0,
  cabinClass: "ECONOMY",
  directOnly: false,
  checkedBaggage: false,
  currency: "BRL",
};

describe("mock + duffel parallel", () => {
  const prevFixture = process.env.DUFFEL_USE_FIXTURE;
  const prevEnabled = process.env.DUFFEL_ENABLED;

  beforeEach(() => {
    process.env.DUFFEL_USE_FIXTURE = "true";
    process.env.DUFFEL_ENABLED = "false";
    resetProviderRegistryCache();
  });

  afterEach(() => {
    process.env.DUFFEL_USE_FIXTURE = prevFixture;
    process.env.DUFFEL_ENABLED = prevEnabled;
    resetProviderRegistryCache();
  });

  it("runs mock and duffel fixture together", async () => {
    const mock = getProviderById("mock")!;
    const duffel = getProviderById("duffel")!;
    expect(duffel.status).toBe("AVAILABLE");

    const results = await executeProvidersInParallel([mock, duffel], request, {
      timeoutMs: 10_000,
    });

    const byId = Object.fromEntries(results.map((r) => [r.providerId, r]));
    expect(byId.mock.status).toBe("SUCCESS");
    expect(byId.duffel.status).toBe("SUCCESS");
    expect(byId.duffel.results.length).toBeGreaterThan(0);
    expect(byId.mock.results.length).toBeGreaterThan(0);
  });
});
