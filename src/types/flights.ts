export type CabinClass =
  | "ECONOMY"
  | "PREMIUM_ECONOMY"
  | "BUSINESS"
  | "FIRST";

export type ProviderCapability =
  | "SEARCH_FLIGHTS"
  | "PRICE_ALERTS"
  | "AWARD_FLIGHTS"
  | "ROUTE_SEARCH"
  | "FLEXIBLE_DATES";

export type ProviderRuntimeStatus =
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "NOT_CONFIGURED"
  | "ERROR";

export type DealClassification =
  | "POOR"
  | "AVERAGE"
  | "GOOD"
  | "VERY_GOOD"
  | "EXCELLENT";

export interface FlightSearchRequest {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string | null;
  adults: number;
  children: number;
  infants: number;
  cabinClass: CabinClass;
  directOnly: boolean;
  checkedBaggage: boolean;
  currency: string;
  maxPrice?: number | null;
  preferredAirlines?: string[];
  excludedAirlines?: string[];
  flexibleDates?: boolean;
  dateRange?: { start: string; end: string } | null;
  maxStops?: number | null;
  originAlternatives?: string[];
  destinationAlternatives?: string[];
}

export interface NormalizedFlightResult {
  provider: string;
  airline: string;
  /** Marketing carrier display name (primary). */
  flightNumber: string | null;
  /** Operating carrier when distinct from marketing; null if unknown/same. */
  operatingCarrier: string | null;
  origin: string;
  destination: string;
  departureDateTime: string;
  arrivalDateTime: string | null;
  returnDepartureDateTime: string | null;
  returnArrivalDateTime: string | null;
  durationMinutes: number | null;
  stops: number;
  cabinClass: CabinClass;
  baggageIncluded: boolean | null;
  price: number | null;
  currency: string;
  taxes: number | null;
  fees: number | null;
  baggagePrice: number | null;
  totalPrice: number | null;
  awardMiles: number | null;
  awardTaxes: number | null;
  bookingUrl: string | null;
  collectedAt: string;
  expiresAt: string | null;
  fareClass: string | null;
  rawResponseHash: string | null;
  providerRequestId: string | null;
  providerResultId: string | null;
  priceType: "CASH" | "AWARD";
}

export interface ProviderCapabilities {
  searchFlights: boolean;
  priceAlerts: boolean;
  awardFlights: boolean;
  routeSearch: boolean;
  flexibleDates: boolean;
}

export interface ProviderHealth {
  status: ProviderRuntimeStatus;
  latencyMs?: number;
  message?: string;
  checkedAt: string;
}

export interface DealScoreResult {
  score: number;
  classification: DealClassification;
  breakdown: Record<string, number>;
}

export interface DeduplicatedOfferGroup {
  dedupeKey: string;
  offers: NormalizedFlightResult[];
  sourceCount: number;
  bestOffer: NormalizedFlightResult;
}

export interface AlertRuleConfig {
  anyDrop: boolean;
  dropPercent10: boolean;
  dropPercent20: boolean;
  newHistoricalLow: boolean;
  belowTarget: boolean;
  dealScoreAbove80: boolean;
  dealScoreAbove90: boolean;
}

export const DEFAULT_ALERT_RULES: AlertRuleConfig = {
  anyDrop: false,
  dropPercent10: true,
  dropPercent20: true,
  newHistoricalLow: true,
  belowTarget: true,
  dealScoreAbove80: false,
  dealScoreAbove90: true,
};
