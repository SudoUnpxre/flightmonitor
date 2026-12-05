import { NonRetryableProviderError } from "@/lib/errors";
import type { FlightSearchProvider } from "@/providers/_base/types";
import type { FlightSearchRequest, NormalizedFlightResult, ProviderHealth } from "@/types/flights";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const emptyCapabilities = {
  searchFlights: true,
  priceAlerts: false,
  awardFlights: false,
  routeSearch: false,
  flexibleDates: false,
};

/** Sempre falha — usado para PARTIAL_SUCCESS. */
export const debugFailProvider: FlightSearchProvider = {
  id: "debug-fail",
  name: "Debug Fail Provider",
  category: "internal",
  capabilities: emptyCapabilities,
  status: "AVAILABLE",
  async search(): Promise<NormalizedFlightResult[]> {
    throw new Error("DEBUG_FAIL intentional error");
  },
  async healthCheck(): Promise<ProviderHealth> {
    return {
      status: "ERROR",
      message: "Always fails",
      checkedAt: new Date().toISOString(),
    };
  },
};

/** Demora mais que o timeout padrão. */
export const debugSlowProvider: FlightSearchProvider = {
  id: "debug-slow",
  name: "Debug Slow Provider",
  category: "internal",
  capabilities: emptyCapabilities,
  status: "AVAILABLE",
  async search(_request: FlightSearchRequest): Promise<NormalizedFlightResult[]> {
    await sleep(Number(process.env.DEBUG_SLOW_MS ?? 35_000));
    return [];
  },
  async healthCheck(): Promise<ProviderHealth> {
    return {
      status: "AVAILABLE",
      message: "Slow on purpose",
      checkedAt: new Date().toISOString(),
    };
  },
};

/** Falha 2 vezes, sucesso na 3ª. */
export const debugFlakyProvider: FlightSearchProvider = {
  id: "debug-flaky",
  name: "Debug Flaky Provider",
  category: "internal",
  capabilities: emptyCapabilities,
  status: "AVAILABLE",
  async search(request: FlightSearchRequest): Promise<NormalizedFlightResult[]> {
    const key = `__flaky_${request.origin}_${request.destination}`;
    const g = globalThis as unknown as Record<string, number>;
    g[key] = (g[key] ?? 0) + 1;
    const attempt = g[key];
    if (attempt < 3) {
      throw new Error(`DEBUG_FLAKY temporary failure attempt=${attempt}`);
    }
    g[key] = 0;
    return [
      {
        provider: "debug-flaky",
        airline: "DEBUG",
        flightNumber: "DBG1",
        operatingCarrier: "DEBUG",
        origin: request.origin,
        destination: request.destination,
        departureDateTime: `${request.departureDate}T10:00:00.000Z`,
        arrivalDateTime: `${request.departureDate}T12:00:00.000Z`,
        returnDepartureDateTime: null,
        returnArrivalDateTime: null,
        durationMinutes: 120,
        stops: 0,
        cabinClass: request.cabinClass,
        baggageIncluded: null,
        price: 999,
        currency: request.currency,
        taxes: null,
        fees: null,
        baggagePrice: null,
        totalPrice: 999,
        awardMiles: null,
        awardTaxes: null,
        bookingUrl: null,
        collectedAt: new Date().toISOString(),
        expiresAt: null,
        fareClass: null,
        rawResponseHash: null,
        providerRequestId: null,
        providerResultId: "flaky-ok",
        priceType: "CASH",
      },
    ];
  },
  async healthCheck(): Promise<ProviderHealth> {
    return {
      status: "AVAILABLE",
      message: "Fails twice then succeeds",
      checkedAt: new Date().toISOString(),
    };
  },
};

/** Erro 401 — não deve ter retry. */
export const debugAuthFailProvider: FlightSearchProvider = {
  id: "debug-auth-fail",
  name: "Debug Auth Fail Provider",
  category: "internal",
  capabilities: emptyCapabilities,
  status: "AVAILABLE",
  async search(): Promise<NormalizedFlightResult[]> {
    throw new NonRetryableProviderError("debug-auth-fail", "Unauthorized — invalid API key", 401);
  },
  async healthCheck(): Promise<ProviderHealth> {
    return {
      status: "ERROR",
      message: "401",
      checkedAt: new Date().toISOString(),
    };
  },
};

export function getDebugProviders(): FlightSearchProvider[] {
  if (process.env.DEBUG !== "true") return [];
  return [debugFailProvider, debugSlowProvider, debugFlakyProvider, debugAuthFailProvider];
}
