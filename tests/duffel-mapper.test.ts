import { describe, expect, it } from "vitest";
import fixture from "@/providers/duffel/fixtures/offer-request.json";
import {
  buildOfferRequestBody,
  buildPassengers,
  mapOfferToNormalized,
  mapOffersToNormalized,
  parseIsoDurationMinutes,
} from "@/providers/duffel/mapper";
import { DuffelValidationError } from "@/providers/duffel/errors";
import type { DuffelOffer, DuffelOfferRequestResponse } from "@/providers/duffel/types";
import type { FlightSearchRequest } from "@/types/flights";

const baseRequest: FlightSearchRequest = {
  origin: "gyn",
  destination: "gru",
  departureDate: "2027-02-10",
  returnDate: null,
  adults: 1,
  children: 0,
  infants: 0,
  cabinClass: "ECONOMY",
  directOnly: false,
  checkedBaggage: false,
  currency: "BRL",
};

describe("duffel mapper — request", () => {
  it("maps one-way without return slice", () => {
    const body = buildOfferRequestBody(baseRequest);
    expect(body.data.slices).toHaveLength(1);
    expect(body.data.slices[0]).toEqual({
      origin: "GYN",
      destination: "GRU",
      departure_date: "2027-02-10",
    });
    expect(body.data.passengers).toEqual([{ type: "adult" }]);
    expect(body.data.cabin_class).toBe("economy");
  });

  it("maps round-trip with second slice", () => {
    const body = buildOfferRequestBody({
      ...baseRequest,
      returnDate: "2027-02-20",
    });
    expect(body.data.slices).toHaveLength(2);
    expect(body.data.slices[1]).toEqual({
      origin: "GRU",
      destination: "GYN",
      departure_date: "2027-02-20",
    });
  });

  it("sets max_connections=0 for directOnly", () => {
    const body = buildOfferRequestBody({ ...baseRequest, directOnly: true });
    expect(body.data.max_connections).toBe(0);
  });

  it("maps children/infants as age (not type)", () => {
    const passengers = buildPassengers({
      ...baseRequest,
      adults: 1,
      children: 1,
      infants: 1,
    });
    expect(passengers).toEqual([{ type: "adult" }, { age: 8 }, { age: 1 }]);
  });

  it("rejects infants > adults", () => {
    expect(() =>
      buildPassengers({ ...baseRequest, adults: 1, children: 0, infants: 2 }),
    ).toThrow(DuffelValidationError);
  });
});

describe("duffel mapper — response", () => {
  const data = (fixture as DuffelOfferRequestResponse).data;

  it("maps valid direct offer fields", () => {
    const offer = data.offers![0] as DuffelOffer;
    const mapped = mapOfferToNormalized(offer, {
      offerRequestId: data.id,
      fallbackCabin: "ECONOMY",
      collectedAt: "2026-06-01T10:00:00.000Z",
    });
    expect(mapped).not.toBeNull();
    expect(mapped!.provider).toBe("duffel");
    expect(mapped!.airline).toBe("LATAM Airlines");
    expect(mapped!.flightNumber).toBe("LA3142");
    expect(mapped!.operatingCarrier).toBe("LATAM Airlines");
    expect(mapped!.origin).toBe("GYN");
    expect(mapped!.destination).toBe("GRU");
    expect(mapped!.stops).toBe(0);
    expect(mapped!.durationMinutes).toBe(115);
    expect(mapped!.price).toBe(780);
    expect(mapped!.taxes).toBe(123.5);
    expect(mapped!.fees).toBeNull();
    expect(mapped!.totalPrice).toBe(903.5);
    expect(mapped!.currency).toBe("BRL");
    expect(mapped!.baggageIncluded).toBe(false);
    expect(mapped!.bookingUrl).toContain("kayak.com.br/flights/");
    expect(mapped!.bookingUrl).toContain("GYN-GRU");
    expect(mapped!.expiresAt).toBe("2026-06-01T10:30:00.000Z");
    expect(mapped!.providerResultId).toBe("off_direct_latam");
    expect(mapped!.providerRequestId).toBe("orq_test_gyn_gru_001");
  });

  it("maps connection stops and round-trip times", () => {
    const offer = data.offers![1] as DuffelOffer;
    const mapped = mapOfferToNormalized(offer, {
      offerRequestId: data.id,
      fallbackCabin: "ECONOMY",
    });
    expect(mapped!.stops).toBe(1);
    expect(mapped!.operatingCarrier).toBe("GOL");
    expect(mapped!.returnDepartureDateTime).toBe("2027-02-20T18:00:00");
    expect(mapped!.returnArrivalDateTime).toBe("2027-02-20T20:00:00");
    expect(mapped!.baggageIncluded).toBe(true);
    expect(mapped!.airline).toBe("GOL");
  });

  it("keeps baggage null when info missing; preserves expired expires_at", () => {
    const offer = data.offers![2] as DuffelOffer;
    const mapped = mapOfferToNormalized(offer, {
      offerRequestId: data.id,
      fallbackCabin: "ECONOMY",
    });
    expect(mapped!.baggageIncluded).toBeNull();
    expect(mapped!.expiresAt).toBe("2020-01-01T00:00:00.000Z");
  });

  it("skips invalid offers without slices", () => {
    const results = mapOffersToNormalized(data.offers as DuffelOffer[], {
      offerRequestId: data.id,
      fallbackCabin: "ECONOMY",
    });
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.providerResultId !== "off_invalid_no_slices")).toBe(true);
  });

  it("handles empty offers", () => {
    expect(
      mapOffersToNormalized([], { offerRequestId: "x", fallbackCabin: "ECONOMY" }),
    ).toEqual([]);
    expect(
      mapOffersToNormalized(null, { offerRequestId: "x", fallbackCabin: "ECONOMY" }),
    ).toEqual([]);
  });

  it("parses ISO durations", () => {
    expect(parseIsoDurationMinutes("PT02H26M")).toBe(146);
    expect(parseIsoDurationMinutes("PT1H55M")).toBe(115);
    expect(parseIsoDurationMinutes(null)).toBeNull();
  });
});
