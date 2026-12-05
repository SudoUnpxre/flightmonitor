import fixture from "@/providers/duffel/fixtures/offer-request.json";
import { mapOffersToNormalized } from "@/providers/duffel/mapper";
import type { CabinClass, NormalizedFlightResult } from "@/types/flights";
import type { DuffelOffer, DuffelOfferRequestResponse } from "@/providers/duffel/types";

/** Offline fixture path for DEBUG pipeline (no network). */
export function searchDuffelFromFixture(
  fallbackCabin: CabinClass = "ECONOMY",
): NormalizedFlightResult[] {
  const data = (fixture as DuffelOfferRequestResponse).data;
  return mapOffersToNormalized(data.offers as DuffelOffer[], {
    offerRequestId: data.id,
    fallbackCabin,
  });
}
