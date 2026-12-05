import { logger } from "@/lib/logger";
import type { FlightSearchRequest, NormalizedFlightResult } from "@/types/flights";
import { createOfferRequest, getDuffelTimeoutMs } from "@/providers/duffel/client";
import { buildOfferRequestBody, mapOffersToNormalized } from "@/providers/duffel/mapper";

/**
 * High-level Duffel adapter: FlightSearchRequest → Duffel API → NormalizedFlightResult[].
 * Retry/timeout at the outer executor layer; this layer handles request mapping + HTTP.
 */
export async function searchDuffelFlights(
  request: FlightSearchRequest,
): Promise<NormalizedFlightResult[]> {
  logger.info("search started", {
    stage: "DUFFEL",
    origin: request.origin,
    destination: request.destination,
    departureDate: request.departureDate,
    returnDate: request.returnDate ?? null,
    adults: request.adults,
    children: request.children,
    infants: request.infants,
    cabinClass: request.cabinClass,
  });

  const body = buildOfferRequestBody(request);
  const timeoutMs = getDuffelTimeoutMs();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await createOfferRequest(body, {
      signal: controller.signal,
      supplierTimeoutMs: Math.min(Math.max(timeoutMs - 5_000, 2_000), 60_000),
    });

    const offerRequestId = response.data.id;
    const offers = response.data.offers ?? [];
    const normalized = mapOffersToNormalized(offers, {
      offerRequestId,
      fallbackCabin: request.cabinClass,
    });

    const lowest = normalized[0]?.totalPrice ?? null;
    const currency = normalized[0]?.currency ?? request.currency;

    logger.info("normalized", {
      stage: "DUFFEL",
      offers: offers.length,
      normalized: normalized.length,
      lowest,
      currency,
    });

    logger.info("completed", {
      stage: "DUFFEL",
      offerRequestId,
      results: normalized.length,
    });

    return normalized;
  } finally {
    clearTimeout(timer);
  }
}
