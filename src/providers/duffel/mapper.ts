import { createHash } from "crypto";
import { buildPublicBookingUrl } from "@/lib/booking-links";
import type { CabinClass, FlightSearchRequest, NormalizedFlightResult } from "@/types/flights";
import { DuffelValidationError } from "@/providers/duffel/errors";
import type {
  DuffelCabinClass,
  DuffelOffer,
  DuffelOfferRequestBody,
  DuffelPassengerInput,
  DuffelSegment,
  DuffelSlice,
} from "@/providers/duffel/types";

const CABIN_MAP: Record<CabinClass, DuffelCabinClass> = {
  ECONOMY: "economy",
  PREMIUM_ECONOMY: "premium_economy",
  BUSINESS: "business",
  FIRST: "first",
};

const CABIN_REVERSE: Record<string, CabinClass> = {
  economy: "ECONOMY",
  premium_economy: "PREMIUM_ECONOMY",
  business: "BUSINESS",
  first: "FIRST",
};

/** Documented defaults when only passenger counts are known (Duffel requires age for <18). */
export const DUFFEL_DEFAULT_CHILD_AGE = 8;
export const DUFFEL_DEFAULT_INFANT_AGE = 1;

export function mapCabinClassToDuffel(cabin: CabinClass): DuffelCabinClass {
  const mapped = CABIN_MAP[cabin];
  if (!mapped) {
    throw new DuffelValidationError(`Unsupported cabin class: ${String(cabin)}`);
  }
  return mapped;
}

export function mapCabinClassFromDuffel(value: string | null | undefined): CabinClass | null {
  if (!value) return null;
  return CABIN_REVERSE[value.toLowerCase()] ?? null;
}

export function buildPassengers(request: FlightSearchRequest): DuffelPassengerInput[] {
  if (request.adults < 1) {
    throw new DuffelValidationError("At least one adult passenger is required");
  }
  if (request.infants > request.adults) {
    throw new DuffelValidationError("Infants cannot exceed adults");
  }

  const passengers: DuffelPassengerInput[] = [];
  for (let i = 0; i < request.adults; i++) {
    passengers.push({ type: "adult" });
  }
  for (let i = 0; i < request.children; i++) {
    passengers.push({ age: DUFFEL_DEFAULT_CHILD_AGE });
  }
  for (let i = 0; i < request.infants; i++) {
    passengers.push({ age: DUFFEL_DEFAULT_INFANT_AGE });
  }
  return passengers;
}

export function buildOfferRequestBody(request: FlightSearchRequest): DuffelOfferRequestBody {
  const origin = request.origin.trim().toUpperCase();
  const destination = request.destination.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) {
    throw new DuffelValidationError("Origin and destination must be 3-letter IATA codes");
  }

  const slices = [
    {
      origin,
      destination,
      departure_date: request.departureDate,
    },
  ];

  if (request.returnDate) {
    slices.push({
      origin: destination,
      destination: origin,
      departure_date: request.returnDate,
    });
  }

  let maxConnections: number | undefined;
  if (request.directOnly) {
    maxConnections = 0;
  } else if (request.maxStops != null && request.maxStops >= 0) {
    maxConnections = request.maxStops;
  }

  return {
    data: {
      slices,
      passengers: buildPassengers(request),
      cabin_class: mapCabinClassToDuffel(request.cabinClass),
      ...(maxConnections !== undefined ? { max_connections: maxConnections } : {}),
    },
  };
}

/** Parse ISO-8601 duration (e.g. PT2H26M) to minutes. */
export function parseIsoDurationMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^P(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)$/i.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 60 + minutes + Math.round(seconds / 60);
}

function parseAmount(value: string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function stopsInSlice(slice: DuffelSlice): number {
  const segments = slice.segments ?? [];
  return Math.max(0, segments.length - 1);
}

function inferBaggageIncluded(slices: DuffelSlice[]): boolean | null {
  let sawBaggageInfo = false;
  let hasChecked = false;

  for (const slice of slices) {
    for (const segment of slice.segments ?? []) {
      for (const pax of segment.passengers ?? []) {
        const bags = pax.baggages;
        if (bags == null) continue;
        sawBaggageInfo = true;
        for (const bag of bags) {
          if (
            (bag.type === "checked" || bag.type === "checked_bag") &&
            (bag.quantity ?? 0) > 0
          ) {
            hasChecked = true;
          }
        }
      }
    }
  }

  if (!sawBaggageInfo) return null;
  return hasChecked;
}

function firstSegment(slice: DuffelSlice | undefined): DuffelSegment | undefined {
  return slice?.segments?.[0];
}

function lastSegment(slice: DuffelSlice | undefined): DuffelSegment | undefined {
  const segs = slice?.segments;
  if (!segs?.length) return undefined;
  return segs[segs.length - 1];
}

function flightNumberFromSegment(segment: DuffelSegment | undefined): string | null {
  if (!segment) return null;
  const code = segment.marketing_carrier?.iata_code;
  const number = segment.marketing_carrier_flight_number;
  if (code && number) return `${code}${number}`;
  if (number) return number;
  return null;
}

export function mapOfferToNormalized(
  offer: DuffelOffer,
  opts: {
    offerRequestId: string;
    fallbackCabin: CabinClass;
    collectedAt?: string;
  },
): NormalizedFlightResult | null {
  const slices = offer.slices ?? [];
  if (slices.length === 0) return null;

  const outbound = slices[0];
  const inbound = slices.length > 1 ? slices[1] : undefined;
  const outFirst = firstSegment(outbound);
  const outLast = lastSegment(outbound);
  const inFirst = firstSegment(inbound);
  const inLast = lastSegment(inbound);

  if (!outFirst?.departing_at) return null;

  const origin =
    outbound.origin?.iata_code ?? outFirst.origin?.iata_code ?? null;
  const destination =
    outbound.destination?.iata_code ?? outLast?.destination?.iata_code ?? null;
  if (!origin || !destination) return null;

  const marketingName =
    outFirst.marketing_carrier?.name ??
    offer.owner?.name ??
    outFirst.marketing_carrier?.iata_code ??
    "Unknown";
  const operatingCarrier = outFirst.operating_carrier?.name ?? null;

  const cabinFromSeg = mapCabinClassFromDuffel(
    outFirst.passengers?.[0]?.cabin_class ?? undefined,
  );

  const durationMinutes =
    parseIsoDurationMinutes(outbound.duration) ??
    (() => {
      if (!outLast?.arriving_at) return null;
      const ms =
        new Date(outLast.arriving_at).getTime() - new Date(outFirst.departing_at).getTime();
      return Number.isFinite(ms) ? Math.round(ms / 60000) : null;
    })();

  const stops = Math.max(...slices.map(stopsInSlice), 0);
  const totalPrice = parseAmount(offer.total_amount);
  const basePrice = parseAmount(offer.base_amount);
  const taxes = parseAmount(offer.tax_amount);
  const currency = offer.total_currency ?? offer.base_currency ?? "USD";

  const fareClass =
    outFirst.passengers?.[0]?.fare_basis_code ??
    outFirst.passengers?.[0]?.cabin_class_marketing_name ??
    null;

  const collectedAt = opts.collectedAt ?? new Date().toISOString();
  const hashSource = JSON.stringify({
    id: offer.id,
    total: offer.total_amount,
    currency: offer.total_currency,
    expires: offer.expires_at,
  });

  return {
    provider: "duffel",
    airline: marketingName,
    flightNumber: flightNumberFromSegment(outFirst),
    operatingCarrier,
    origin: origin.toUpperCase(),
    destination: destination.toUpperCase(),
    departureDateTime: outFirst.departing_at,
    arrivalDateTime: outLast?.arriving_at ?? null,
    returnDepartureDateTime: inFirst?.departing_at ?? null,
    returnArrivalDateTime: inLast?.arriving_at ?? null,
    durationMinutes,
    stops,
    cabinClass: cabinFromSeg ?? opts.fallbackCabin,
    baggageIncluded: inferBaggageIncluded(slices),
    price: basePrice,
    currency,
    taxes,
    fees: null,
    baggagePrice: null,
    totalPrice,
    awardMiles: null,
    awardTaxes: null,
    bookingUrl: buildPublicBookingUrl({
      origin,
      destination,
      departureDate: outFirst.departing_at.slice(0, 10),
      returnDate: inFirst?.departing_at?.slice(0, 10) ?? null,
    }),
    collectedAt,
    expiresAt: offer.expires_at ?? null,
    fareClass,
    rawResponseHash: createHash("sha256").update(hashSource).digest("hex"),
    providerRequestId: opts.offerRequestId,
    providerResultId: offer.id,
    priceType: "CASH",
  };
}

export function mapOffersToNormalized(
  offers: DuffelOffer[] | null | undefined,
  opts: { offerRequestId: string; fallbackCabin: CabinClass; collectedAt?: string },
): NormalizedFlightResult[] {
  if (!offers?.length) return [];
  const results: NormalizedFlightResult[] = [];
  for (const offer of offers) {
    const mapped = mapOfferToNormalized(offer, opts);
    if (mapped) results.push(mapped);
  }
  return results.sort((a, b) => (a.totalPrice ?? Infinity) - (b.totalPrice ?? Infinity));
}
