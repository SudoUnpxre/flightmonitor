import type { DeduplicatedOfferGroup, NormalizedFlightResult } from "@/types/flights";

function roundToMinutes(iso: string | null, bucketMinutes = 15): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const ms = bucketMinutes * 60 * 1000;
  return new Date(Math.round(d.getTime() / ms) * ms).toISOString();
}

export function buildDedupeKey(offer: NormalizedFlightResult): string {
  return [
    offer.origin.toUpperCase(),
    offer.destination.toUpperCase(),
    offer.airline.toUpperCase().trim(),
    (offer.flightNumber ?? "").toUpperCase().replace(/\s+/g, ""),
    roundToMinutes(offer.departureDateTime),
    roundToMinutes(offer.returnDepartureDateTime),
    String(offer.stops),
    offer.cabinClass,
    String(offer.durationMinutes ?? ""),
  ].join("|");
}

function cashTotal(offer: NormalizedFlightResult): number | null {
  if (offer.priceType === "AWARD") return null;
  return offer.totalPrice ?? offer.price;
}

export function deduplicateOffers(
  offers: NormalizedFlightResult[],
): DeduplicatedOfferGroup[] {
  const map = new Map<string, NormalizedFlightResult[]>();

  for (const offer of offers) {
    if (offer.priceType === "AWARD") {
      // milhas não misturam com cash — grupo próprio
      const key = `AWARD|${buildDedupeKey(offer)}|${offer.awardMiles ?? ""}`;
      const list = map.get(key) ?? [];
      list.push(offer);
      map.set(key, list);
      continue;
    }
    const key = buildDedupeKey(offer);
    const list = map.get(key) ?? [];
    list.push(offer);
    map.set(key, list);
  }

  const groups: DeduplicatedOfferGroup[] = [];

  for (const [dedupeKey, groupOffers] of map.entries()) {
    const bestOffer = groupOffers.reduce((best, current) => {
      if (current.priceType === "AWARD") {
        const bestMiles = best.awardMiles ?? Number.POSITIVE_INFINITY;
        const curMiles = current.awardMiles ?? Number.POSITIVE_INFINITY;
        return curMiles < bestMiles ? current : best;
      }
      const bestPrice = cashTotal(best) ?? Number.POSITIVE_INFINITY;
      const curPrice = cashTotal(current) ?? Number.POSITIVE_INFINITY;
      return curPrice < bestPrice ? current : best;
    });

    groups.push({
      dedupeKey,
      offers: groupOffers,
      sourceCount: new Set(groupOffers.map((o) => o.provider)).size,
      bestOffer,
    });
  }

  return groups.sort((a, b) => {
    const pa = cashTotal(a.bestOffer) ?? Number.POSITIVE_INFINITY;
    const pb = cashTotal(b.bestOffer) ?? Number.POSITIVE_INFINITY;
    return pa - pb;
  });
}

export function findBestOffer(offers: NormalizedFlightResult[]) {
  const cash = offers.filter((o) => o.priceType === "CASH" && (o.totalPrice ?? o.price) != null);
  const lowestPrice = cash.reduce<NormalizedFlightResult | null>((best, cur) => {
    if (!best) return cur;
    return (cur.totalPrice ?? cur.price)! < (best.totalPrice ?? best.price)! ? cur : best;
  }, null);

  const shortest = [...offers].sort(
    (a, b) => (a.durationMinutes ?? 99999) - (b.durationMinutes ?? 99999),
  )[0] ?? null;

  const fewestStops = [...offers].sort((a, b) => a.stops - b.stops)[0] ?? null;

  return {
    lowestPrice,
    shortestDuration: shortest,
    fewestStops,
  };
}
