/**
 * Gera links públicos de busca que o usuário consegue abrir.
 * Não inventa preço — só a URL da rota/datas para o usuário conferir no site.
 */

export type BookingLinkInput = {
  origin: string;
  destination: string;
  departureDate: string; // YYYY-MM-DD
  returnDate?: string | null;
  adults?: number;
  cabinClass?: string;
};

function ymd(value: string): string {
  return value.slice(0, 10);
}

function cabinParam(cabin?: string): string {
  switch (cabin) {
    case "PREMIUM_ECONOMY":
      return "premium";
    case "BUSINESS":
      return "business";
    case "FIRST":
      return "first";
    default:
      return "economy";
  }
}

/** Kayak BR — deep link estável para ida/volta. */
export function buildKayakSearchUrl(input: BookingLinkInput): string {
  const origin = input.origin.toUpperCase();
  const destination = input.destination.toUpperCase();
  const dep = ymd(input.departureDate);
  const adults = Math.max(1, input.adults ?? 1);
  const cabin = cabinParam(input.cabinClass);
  const ret = input.returnDate ? ymd(input.returnDate) : null;
  const path = ret
    ? `${origin}-${destination}/${dep}/${ret}`
    : `${origin}-${destination}/${dep}`;
  const qs = new URLSearchParams({
    sort: "bestflight_a",
    adults: String(adults),
    cabin,
  });
  return `https://www.kayak.com.br/flights/${path}?${qs.toString()}`;
}

/** Google Flights (pt-BR) via query textual — abre a busca da rota. */
export function buildGoogleFlightsSearchUrl(input: BookingLinkInput): string {
  const origin = input.origin.toUpperCase();
  const destination = input.destination.toUpperCase();
  const dep = ymd(input.departureDate);
  const ret = input.returnDate ? ymd(input.returnDate) : null;
  const q = ret
    ? `Voos de ${origin} para ${destination} em ${dep} volta ${ret}`
    : `Voos de ${origin} para ${destination} em ${dep}`;
  const qs = new URLSearchParams({
    hl: "pt-BR",
    curr: "BRL",
    q,
  });
  return `https://www.google.com/travel/flights?${qs.toString()}`;
}

export function buildPublicBookingUrl(input: BookingLinkInput): string {
  return buildKayakSearchUrl(input);
}

/** Detecta links placeholder / inválidos do mock antigo. */
export function isBrokenBookingUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === "example.local" ||
      host === "example.com" ||
      host.endsWith(".local") ||
      host === "localhost"
    );
  } catch {
    return true;
  }
}

export function resolveBookingUrl(opts: {
  bookingUrl: string | null | undefined;
  origin: string;
  destination: string;
  departureDateTime: string | Date;
  returnDepartureDateTime?: string | Date | null;
  adults?: number;
  cabinClass?: string;
}): string {
  if (!isBrokenBookingUrl(opts.bookingUrl)) {
    return opts.bookingUrl!;
  }
  const departureDate =
    typeof opts.departureDateTime === "string"
      ? opts.departureDateTime
      : opts.departureDateTime.toISOString();
  const returnDate = opts.returnDepartureDateTime
    ? typeof opts.returnDepartureDateTime === "string"
      ? opts.returnDepartureDateTime
      : opts.returnDepartureDateTime.toISOString()
    : null;
  return buildPublicBookingUrl({
    origin: opts.origin,
    destination: opts.destination,
    departureDate,
    returnDate,
    adults: opts.adults,
    cabinClass: opts.cabinClass,
  });
}
