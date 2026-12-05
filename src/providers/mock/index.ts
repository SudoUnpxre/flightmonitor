import { createHash } from "crypto";
import { buildPublicBookingUrl } from "@/lib/booking-links";
import type {
  FlightSearchProvider,
  ProviderCategorySlug,
} from "@/providers/_base/types";
import type {
  FlightSearchRequest,
  NormalizedFlightResult,
  ProviderHealth,
} from "@/types/flights";

const AIRLINES = [
  { code: "LA", name: "LATAM", base: 850 },
  { code: "G3", name: "GOL", base: 920 },
  { code: "AD", name: "Azul", base: 890 },
] as const;

function seededRandom(seed: string): () => number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  return () => {
    h = (Math.imul(h ^ (h >>> 16), 2246822507) + Math.imul(h ^ (h >>> 13), 3266489909)) | 0;
    return ((h >>> 0) % 10000) / 10000;
  };
}

function addHours(isoDate: string, hours: number, minutes = 0): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export const mockFlightProvider: FlightSearchProvider = {
  id: "mock",
  name: "Mock Flight Provider",
  category: "internal" as ProviderCategorySlug,
  capabilities: {
    searchFlights: true,
    priceAlerts: true,
    awardFlights: false,
    routeSearch: false,
    flexibleDates: true,
  },
  status: "AVAILABLE",

  async search(request: FlightSearchRequest): Promise<NormalizedFlightResult[]> {
    const seed = [
      request.origin,
      request.destination,
      request.departureDate,
      request.returnDate ?? "",
      String(request.adults),
    ].join("|");
    const rand = seededRandom(seed);
    const collectedAt = new Date().toISOString();
    const results: NormalizedFlightResult[] = [];

    // variação temporal leve para simular flutuações de monitoramento
    const hourFactor = 1 + Math.sin(Date.now() / (1000 * 60 * 30)) * 0.04;

    for (const airline of AIRLINES) {
      for (let variant = 0; variant < 2; variant++) {
        const jitter = 0.85 + rand() * 0.35;
        const base = Math.round(airline.base * jitter * hourFactor);
        const taxes = Math.round(base * 0.12);
        const fees = Math.round(40 + rand() * 60);
        const baggagePrice = request.checkedBaggage ? Math.round(120 + rand() * 80) : 0;
        const total = base + taxes + fees + baggagePrice;
        const stops = request.directOnly ? 0 : rand() > 0.55 ? 0 : 1;
        const duration = 90 + Math.round(rand() * 80) + stops * 70;
        const depHour = 6 + Math.floor(rand() * 14);
        const depMin = Math.floor(rand() * 4) * 15;
        const departureDateTime = addHours(request.departureDate, depHour, depMin);
        const arrival = new Date(departureDateTime);
        arrival.setUTCMinutes(arrival.getUTCMinutes() + duration);

        let returnDepartureDateTime: string | null = null;
        let returnArrivalDateTime: string | null = null;
        if (request.returnDate) {
          const rHour = 8 + Math.floor(rand() * 12);
          returnDepartureDateTime = addHours(request.returnDate, rHour, depMin);
          const rArr = new Date(returnDepartureDateTime);
          rArr.setUTCMinutes(rArr.getUTCMinutes() + duration);
          returnArrivalDateTime = rArr.toISOString();
        }

        const flightNumber = `${airline.code}${100 + Math.floor(rand() * 800)}`;
        const providerResultId = `${airline.code}-${flightNumber}-${variant}`;
        const raw = JSON.stringify({ base, taxes, fees, baggagePrice, total, providerResultId });

        results.push({
          provider: "mock",
          airline: airline.name,
          flightNumber,
          operatingCarrier: airline.name,
          origin: request.origin.toUpperCase(),
          destination: request.destination.toUpperCase(),
          departureDateTime,
          arrivalDateTime: arrival.toISOString(),
          returnDepartureDateTime,
          returnArrivalDateTime,
          durationMinutes: duration,
          stops,
          cabinClass: request.cabinClass,
          baggageIncluded: request.checkedBaggage || baggagePrice === 0 ? request.checkedBaggage : false,
          price: base,
          currency: request.currency || "BRL",
          taxes,
          fees,
          baggagePrice: request.checkedBaggage ? baggagePrice : null,
          totalPrice: total,
          awardMiles: null,
          awardTaxes: null,
          bookingUrl: buildPublicBookingUrl({
            origin: request.origin,
            destination: request.destination,
            departureDate: request.departureDate,
            returnDate: request.returnDate,
            adults: request.adults,
            cabinClass: request.cabinClass,
          }),
          collectedAt,
          expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          fareClass: "Y",
          rawResponseHash: createHash("sha256").update(raw).digest("hex"),
          providerRequestId: createHash("sha256").update(seed).digest("hex").slice(0, 16),
          providerResultId,
          priceType: "CASH",
        });
      }
    }

    if (request.maxPrice != null) {
      return results.filter((r) => (r.totalPrice ?? Infinity) <= request.maxPrice!);
    }
    return results.sort((a, b) => (a.totalPrice ?? 0) - (b.totalPrice ?? 0));
  },

  async healthCheck(): Promise<ProviderHealth> {
    return {
      status: "AVAILABLE",
      latencyMs: 1,
      message: "Mock provider ready",
      checkedAt: new Date().toISOString(),
    };
  },
};
