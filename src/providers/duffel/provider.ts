import { assertDuffelFixtureAllowed } from "@/config/runtime";
import type { FlightSearchProvider, ProviderCategorySlug } from "@/providers/_base/types";
import type { FlightSearchRequest, NormalizedFlightResult, ProviderHealth } from "@/types/flights";
import { ProviderNotConfiguredError } from "@/providers/_base/types";
import { searchDuffelFlights } from "@/providers/duffel/adapter";
import {
  getDuffelToken,
  isDuffelEnabled,
  pingDuffelAuth,
} from "@/providers/duffel/client";
import { searchDuffelFromFixture } from "@/providers/duffel/fixture";

function isDuffelFixtureMode(): boolean {
  if (process.env.DUFFEL_USE_FIXTURE !== "true") return false;
  assertDuffelFixtureAllowed();
  return true;
}

function resolveStatus(): FlightSearchProvider["status"] {
  if (isDuffelFixtureMode()) return "AVAILABLE";
  if (!isDuffelEnabled() || !getDuffelToken()) {
    return "NOT_CONFIGURED";
  }
  return "AVAILABLE";
}

export function createDuffelProvider(): FlightSearchProvider {
  return {
    id: "duffel",
    name: "Duffel Flights API",
    category: "agencias_e_otas" as ProviderCategorySlug,
    capabilities: {
      searchFlights: true,
      priceAlerts: false,
      awardFlights: false,
      routeSearch: false,
      flexibleDates: false,
    },
    get status() {
      return resolveStatus();
    },

    async search(request: FlightSearchRequest): Promise<NormalizedFlightResult[]> {
      if (isDuffelFixtureMode()) {
        return searchDuffelFromFixture(request.cabinClass);
      }
      if (!isDuffelEnabled() || !getDuffelToken()) {
        throw new ProviderNotConfiguredError(
          "duffel",
          "Duffel is not configured (set DUFFEL_ENABLED=true and DUFFEL_API_TOKEN)",
        );
      }
      return searchDuffelFlights(request);
    },

    async healthCheck(): Promise<ProviderHealth> {
      const checkedAt = new Date().toISOString();
      if (isDuffelFixtureMode()) {
        return {
          status: "AVAILABLE",
          latencyMs: 1,
          message: "DUFFEL_USE_FIXTURE=true (offline fixture)",
          checkedAt,
        };
      }
      if (!isDuffelEnabled() || !getDuffelToken()) {
        return {
          status: "NOT_CONFIGURED",
          message: "DUFFEL_ENABLED=false or DUFFEL_API_TOKEN missing",
          checkedAt,
        };
      }

      const started = Date.now();
      const ping = await pingDuffelAuth();
      const latencyMs = Date.now() - started;

      if (!ping.ok) {
        return {
          status: ping.status === 401 || ping.status === 403 ? "ERROR" : "UNAVAILABLE",
          latencyMs,
          message: ping.message,
          checkedAt,
        };
      }

      return {
        status: "AVAILABLE",
        latencyMs,
        message: "Duffel auth OK",
        checkedAt,
      };
    },
  };
}

export const duffelFlightProvider = createDuffelProvider();
