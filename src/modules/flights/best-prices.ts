import { toNumber } from "@/lib/utils";

export type OfferForBestPrices = {
  id: string;
  providerSlug: string;
  totalPrice: number | string | { toString(): string } | null;
  dealScore: number | null;
  bookingUrl: string | null;
  expiresAt: Date | null;
  collectedAt: Date;
  sourceCount: number;
  isBestPrice: boolean;
  baggageIncluded: boolean | null;
  flight: {
    id: string;
    airline: string;
    flightNumber: string | null;
    departureDateTime: Date;
    durationMinutes: number | null;
    stops: number;
  };
};

export type ProviderLeaderboardRow = {
  providerSlug: string;
  offerCount: number;
  bestPrice: number;
  bestOfferId: string;
  avgPrice: number;
};

export type FlightComparisonRow = {
  flightId: string;
  airline: string;
  flightNumber: string | null;
  departureDateTime: Date;
  durationMinutes: number | null;
  stops: number;
  bestPrice: number;
  bestProviderSlug: string;
  bestBookingUrl: string | null;
  sourceCount: number;
  byProvider: Array<{
    providerSlug: string;
    price: number;
    offerId: string;
    bookingUrl: string | null;
    deltaVsBest: number;
  }>;
};

export type BestPricesGuide = {
  rankedOffers: OfferForBestPrices[];
  providerLeaderboard: ProviderLeaderboardRow[];
  flightComparisons: FlightComparisonRow[];
  absoluteBest: OfferForBestPrices | null;
  providerCount: number;
  offerCount: number;
};

function priceOf(offer: OfferForBestPrices): number | null {
  return toNumber(offer.totalPrice);
}

/** Monta a guia de melhores preços a partir das ofertas da última execução. */
export function buildBestPricesGuide(offers: OfferForBestPrices[]): BestPricesGuide {
  const withPrice = offers
    .map((o) => ({ offer: o, price: priceOf(o) }))
    .filter((x): x is { offer: OfferForBestPrices; price: number } => x.price != null)
    .sort((a, b) => a.price - b.price);

  const rankedOffers = withPrice.map((x) => x.offer);
  const absoluteBest = rankedOffers[0] ?? null;

  const byProvider = new Map<string, { prices: number[]; best: OfferForBestPrices; bestPrice: number }>();
  for (const { offer, price } of withPrice) {
    const cur = byProvider.get(offer.providerSlug);
    if (!cur) {
      byProvider.set(offer.providerSlug, {
        prices: [price],
        best: offer,
        bestPrice: price,
      });
      continue;
    }
    cur.prices.push(price);
    if (price < cur.bestPrice) {
      cur.best = offer;
      cur.bestPrice = price;
    }
  }

  const providerLeaderboard: ProviderLeaderboardRow[] = [...byProvider.entries()]
    .map(([providerSlug, data]) => ({
      providerSlug,
      offerCount: data.prices.length,
      bestPrice: data.bestPrice,
      bestOfferId: data.best.id,
      avgPrice: data.prices.reduce((a, b) => a + b, 0) / data.prices.length,
    }))
    .sort((a, b) => a.bestPrice - b.bestPrice);

  const byFlight = new Map<string, OfferForBestPrices[]>();
  for (const offer of rankedOffers) {
    const list = byFlight.get(offer.flight.id) ?? [];
    list.push(offer);
    byFlight.set(offer.flight.id, list);
  }

  const flightComparisons: FlightComparisonRow[] = [...byFlight.values()]
    .map((flightOffers) => {
      const priced = flightOffers
        .map((o) => ({ o, price: priceOf(o)! }))
        .filter((x) => x.price != null)
        .sort((a, b) => a.price - b.price);
      const best = priced[0]!;
      // Um preço por provider (o mais barato daquele site para este voo)
      const providerBest = new Map<string, (typeof priced)[0]>();
      for (const row of priced) {
        const existing = providerBest.get(row.o.providerSlug);
        if (!existing || row.price < existing.price) {
          providerBest.set(row.o.providerSlug, row);
        }
      }
      return {
        flightId: best.o.flight.id,
        airline: best.o.flight.airline,
        flightNumber: best.o.flight.flightNumber,
        departureDateTime: best.o.flight.departureDateTime,
        durationMinutes: best.o.flight.durationMinutes,
        stops: best.o.flight.stops,
        bestPrice: best.price,
        bestProviderSlug: best.o.providerSlug,
        bestBookingUrl: best.o.bookingUrl,
        sourceCount: providerBest.size,
        byProvider: [...providerBest.values()]
          .sort((a, b) => a.price - b.price)
          .map((row) => ({
            providerSlug: row.o.providerSlug,
            price: row.price,
            offerId: row.o.id,
            bookingUrl: row.o.bookingUrl,
            deltaVsBest: row.price - best.price,
          })),
      };
    })
    .sort((a, b) => a.bestPrice - b.bestPrice);

  return {
    rankedOffers,
    providerLeaderboard,
    flightComparisons,
    absoluteBest,
    providerCount: providerLeaderboard.length,
    offerCount: rankedOffers.length,
  };
}

export function providerDisplayName(slug: string): string {
  const labels: Record<string, string> = {
    mock: "Mock (simulado)",
    duffel: "Duffel (ao vivo)",
    "google-flights": "Google Flights",
    skyscanner: "Skyscanner",
    kayak: "Kayak",
    momondo: "Momondo",
    decolar: "Decolar",
    kiwi: "Kiwi",
  };
  return labels[slug] ?? slug;
}
