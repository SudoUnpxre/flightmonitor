import { describe, expect, it } from "vitest";
import {
  buildAllSiteSearchLinks,
  buildKayakSearchUrl,
  isBrokenBookingUrl,
  resolveBookingUrl,
} from "@/lib/booking-links";

describe("booking-links", () => {
  it("builds a working Kayak roundtrip URL", () => {
    const url = buildKayakSearchUrl({
      origin: "gyn",
      destination: "gru",
      departureDate: "2027-02-10",
      returnDate: "2027-02-20",
      adults: 1,
      cabinClass: "ECONOMY",
    });
    expect(url).toBe(
      "https://www.kayak.com.br/flights/GYN-GRU/2027-02-10/2027-02-20?sort=bestflight_a&adults=1&cabin=economy",
    );
  });

  it("rewrites broken example.local links", () => {
    const url = resolveBookingUrl({
      bookingUrl: "https://example.local/book/GYN-GRU/LA123",
      origin: "GYN",
      destination: "GRU",
      departureDateTime: "2027-02-10T10:00:00.000Z",
      returnDepartureDateTime: "2027-02-20T10:00:00.000Z",
    });
    expect(isBrokenBookingUrl(url)).toBe(false);
    expect(url).toContain("kayak.com.br");
    expect(url).toContain("GYN-GRU/2027-02-10/2027-02-20");
  });

  it("builds deep links for major sites", () => {
    const links = buildAllSiteSearchLinks({
      origin: "GYN",
      destination: "GRU",
      departureDate: "2027-02-10",
      returnDate: "2027-02-20",
      adults: 1,
    });
    const bySlug = Object.fromEntries(links.map((l) => [l.slug, l]));
    expect(bySlug["google-flights"]?.kind).toBe("search");
    expect(bySlug.skyscanner?.url).toContain("skyscanner.com.br");
    expect(bySlug.decolar?.url).toContain("decolar.com");
    expect(bySlug.latam?.url).toContain("latamairlines.com");
    expect(links.filter((l) => l.kind === "search").length).toBeGreaterThanOrEqual(8);
  });
});
