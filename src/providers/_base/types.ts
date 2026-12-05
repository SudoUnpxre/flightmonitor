import type {
  FlightSearchRequest,
  NormalizedFlightResult,
  ProviderCapabilities,
  ProviderHealth,
  ProviderRuntimeStatus,
} from "@/types/flights";

export type ProviderCategorySlug =
  | "comparadores_populares"
  | "sites_menos_conhecidos"
  | "alertas_e_promocoes"
  | "agencias_e_otas"
  | "companhias_aereas"
  | "programas_de_milhas"
  | "ferramentas_de_rotas"
  | "internal";

export interface FlightSearchProvider {
  id: string;
  name: string;
  category: ProviderCategorySlug;
  capabilities: ProviderCapabilities;
  status: ProviderRuntimeStatus;
  search(request: FlightSearchRequest): Promise<NormalizedFlightResult[]>;
  healthCheck(): Promise<ProviderHealth>;
}

export class ProviderNotConfiguredError extends Error {
  readonly providerId: string;

  constructor(providerId: string, message?: string) {
    super(message ?? `Provider ${providerId} is not configured`);
    this.name = "ProviderNotConfiguredError";
    this.providerId = providerId;
  }
}

export class ProviderTimeoutError extends Error {
  readonly providerId: string;

  constructor(providerId: string, timeoutMs: number) {
    super(`Provider ${providerId} timed out after ${timeoutMs}ms`);
    this.name = "ProviderTimeoutError";
    this.providerId = providerId;
  }
}

export function capabilitiesFromList(list: string[]): ProviderCapabilities {
  return {
    searchFlights: list.includes("SEARCH_FLIGHTS"),
    priceAlerts: list.includes("PRICE_ALERTS"),
    awardFlights: list.includes("AWARD_FLIGHTS"),
    routeSearch: list.includes("ROUTE_SEARCH"),
    flexibleDates: list.includes("FLEXIBLE_DATES"),
  };
}
