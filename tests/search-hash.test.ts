import { describe, expect, it } from "vitest";
import { buildSearchHash } from "@/lib/search-hash";

describe("buildSearchHash", () => {
  it("is deterministic and case-insensitive for airports", () => {
    const a = buildSearchHash({
      origin: "gyn",
      destination: "gru",
      departureDate: "2027-02-10",
      returnDate: "2027-02-20",
      adults: 1,
      children: 0,
      infants: 0,
      cabinClass: "ECONOMY",
      directOnly: false,
      checkedBaggage: false,
      currency: "brl",
    });
    const b = buildSearchHash({
      origin: "GYN",
      destination: "GRU",
      departureDate: "2027-02-10",
      returnDate: "2027-02-20",
      adults: 1,
      children: 0,
      infants: 0,
      cabinClass: "ECONOMY",
      directOnly: false,
      checkedBaggage: false,
      currency: "BRL",
    });
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });
});
