import { createHash } from "crypto";
import type { FlightSearchRequest } from "@/types/flights";

export function buildSearchHash(input: {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string | null;
  adults: number;
  children: number;
  infants: number;
  cabinClass: string;
  directOnly: boolean;
  checkedBaggage: boolean;
  currency: string;
}): string {
  const canonical = [
    input.origin.toUpperCase(),
    input.destination.toUpperCase(),
    input.departureDate,
    input.returnDate ?? "",
    String(input.adults),
    String(input.children),
    String(input.infants),
    input.cabinClass,
    input.directOnly ? "1" : "0",
    input.checkedBaggage ? "1" : "0",
    input.currency.toUpperCase(),
  ].join("|");

  return createHash("sha256").update(canonical).digest("hex");
}

export function hashFromRequest(request: FlightSearchRequest): string {
  return buildSearchHash({
    origin: request.origin,
    destination: request.destination,
    departureDate: request.departureDate,
    returnDate: request.returnDate,
    adults: request.adults,
    children: request.children,
    infants: request.infants,
    cabinClass: request.cabinClass,
    directOnly: request.directOnly,
    checkedBaggage: request.checkedBaggage,
    currency: request.currency,
  });
}
