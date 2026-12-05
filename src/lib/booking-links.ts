/**
 * Links públicos de busca por site.
 * Não inventa preço — só abre a mesma rota/datas para o usuário conferir.
 */

export type BookingLinkInput = {
  origin: string;
  destination: string;
  departureDate: string; // YYYY-MM-DD
  returnDate?: string | null;
  adults?: number;
  children?: number;
  infants?: number;
  cabinClass?: string;
};

export type SiteSearchLink = {
  slug: string;
  name: string;
  category: "comparadores" | "otas" | "companhias" | "outros";
  url: string;
  /** deep link com datas vs só homepage do site */
  kind: "search" | "homepage";
};

function ymd(value: string): string {
  return value.slice(0, 10);
}

function yymmdd(value: string): string {
  const d = ymd(value).replaceAll("-", "");
  return d.slice(2); // YYMMDD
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

function normalizeInput(input: BookingLinkInput) {
  return {
    origin: input.origin.toUpperCase(),
    destination: input.destination.toUpperCase(),
    dep: ymd(input.departureDate),
    ret: input.returnDate ? ymd(input.returnDate) : null,
    adults: Math.max(1, input.adults ?? 1),
    children: Math.max(0, input.children ?? 0),
    infants: Math.max(0, input.infants ?? 0),
    cabin: cabinParam(input.cabinClass),
    cabinClass: input.cabinClass ?? "ECONOMY",
  };
}

/** Kayak BR */
export function buildKayakSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults, cabin } = normalizeInput(input);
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

/** Google Flights (pt-BR) */
export function buildGoogleFlightsSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret } = normalizeInput(input);
  const q = ret
    ? `Voos de ${origin} para ${destination} em ${dep} volta ${ret}`
    : `Voos de ${origin} para ${destination} em ${dep}`;
  const qs = new URLSearchParams({ hl: "pt-BR", curr: "BRL", q });
  return `https://www.google.com/travel/flights?${qs.toString()}`;
}

/** Skyscanner BR */
export function buildSkyscannerSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults } = normalizeInput(input);
  const o = origin.toLowerCase();
  const d = destination.toLowerCase();
  const depCode = yymmdd(dep);
  const path = ret
    ? `${o}/${d}/${depCode}/${yymmdd(ret)}`
    : `${o}/${d}/${depCode}`;
  return `https://www.skyscanner.com.br/transporte/passagens-aereas/${path}/?adults=${adults}&adultsv2=${adults}&cabinclass=economy&rtn=${ret ? 1 : 0}&preferdirects=false&outboundaltsenabled=false&inboundaltsenabled=false`;
}

/** Momondo BR (mesmo padrão Kayak) */
export function buildMomondoSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults, cabin } = normalizeInput(input);
  const path = ret
    ? `${origin}-${destination}/${dep}/${ret}`
    : `${origin}-${destination}/${dep}`;
  const qs = new URLSearchParams({
    sort: "bestflight_a",
    adults: String(adults),
    cabin,
  });
  return `https://www.momondo.com.br/flight-search/${path}?${qs.toString()}`;
}

/** Decolar */
export function buildDecolarSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults, children, infants } = normalizeInput(input);
  if (ret) {
    return `https://www.decolar.com/shop/flights/results/roundtrip/${origin}/${destination}/${dep}/${ret}/${adults}/${children}/${infants}/NA/NA/NA/NA/NA`;
  }
  return `https://www.decolar.com/shop/flights/results/oneway/${origin}/${destination}/${dep}/${adults}/${children}/${infants}/NA/NA/NA/NA`;
}

/** Kiwi.com */
export function buildKiwiSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults, children, infants, cabin } =
    normalizeInput(input);
  const o = origin.toLowerCase();
  const d = destination.toLowerCase();
  const path = ret
    ? `${o}/${d}/${dep}/${ret}/${adults}/${children}/${infants}/${cabin}`
    : `${o}/${d}/${dep}/no-return/${adults}/${children}/${infants}/${cabin}`;
  return `https://www.kiwi.com/br/busca/results/${path}`;
}

/** Expedia BR */
export function buildExpediaSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults } = normalizeInput(input);
  const [y1, m1, d1] = dep.split("-");
  const fmt = (y: string, m: string, d: string) => `${m}/${d}/${y}`;
  const leg1 = `from:${origin},to:${destination},departure:${fmt(y1!, m1!, d1!)}TANYT`;
  if (!ret) {
    const qs = new URLSearchParams({
      trip: "oneway",
      leg1,
      passengers: `adults:${adults}`,
      mode: "search",
    });
    return `https://www.expedia.com.br/Flights-Search?${qs.toString()}`;
  }
  const [y2, m2, d2] = ret.split("-");
  const leg2 = `from:${destination},to:${origin},departure:${fmt(y2!, m2!, d2!)}TANYT`;
  const qs = new URLSearchParams({
    trip: "roundtrip",
    leg1,
    leg2,
    passengers: `adults:${adults}`,
    mode: "search",
  });
  return `https://www.expedia.com.br/Flights-Search?${qs.toString()}`;
}

/** LATAM */
export function buildLatamSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults, children, infants, cabinClass } =
    normalizeInput(input);
  const cabin =
    cabinClass === "BUSINESS"
      ? "Business"
      : cabinClass === "PREMIUM_ECONOMY"
        ? "PremiumEconomy"
        : "Economy";
  const qs = new URLSearchParams({
    origin,
    destination,
    outbound: dep,
    adt: String(adults),
    chd: String(children),
    inf: String(infants),
    trip: ret ? "RT" : "OW",
    cabin,
    redemption: "false",
    sort: "RECOMMENDED",
  });
  if (ret) qs.set("inbound", ret);
  return `https://www.latamairlines.com/br/pt/oferta-voos?${qs.toString()}`;
}

/** GOL — página de compra com query simples */
export function buildGolSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults } = normalizeInput(input);
  const qs = new URLSearchParams({
    decolagem: `${origin},${dep}`,
    "adultos[0]": String(adults),
  });
  if (ret) qs.set("retorno", `${destination},${ret}`);
  else qs.set("so-ida", "true");
  return `https://b2c.voegol.com.br/compra?${qs.toString()}`;
}

/** Azul */
export function buildAzulSearchUrl(input: BookingLinkInput): string {
  const { origin, destination, dep, ret, adults } = normalizeInput(input);
  const base = "https://www.voeazul.com.br/br/pt/home";
  if (ret) {
    return `${base}#/busca?origem=${origin}&destino=${destination}&ida=${dep}&volta=${ret}&adultos=${adults}`;
  }
  return `${base}#/busca?origem=${origin}&destino=${destination}&ida=${dep}&adultos=${adults}`;
}

export function buildPublicBookingUrl(input: BookingLinkInput): string {
  return buildKayakSearchUrl(input);
}

/**
 * Todos os sites relevantes com deep link (quando possível) ou homepage.
 * Usado na guia "comparar em todos os sites".
 */
export function buildAllSiteSearchLinks(input: BookingLinkInput): SiteSearchLink[] {
  const links: SiteSearchLink[] = [
    {
      slug: "google-flights",
      name: "Google Flights",
      category: "comparadores",
      url: buildGoogleFlightsSearchUrl(input),
      kind: "search",
    },
    {
      slug: "skyscanner",
      name: "Skyscanner",
      category: "comparadores",
      url: buildSkyscannerSearchUrl(input),
      kind: "search",
    },
    {
      slug: "kayak",
      name: "KAYAK",
      category: "comparadores",
      url: buildKayakSearchUrl(input),
      kind: "search",
    },
    {
      slug: "momondo",
      name: "Momondo",
      category: "comparadores",
      url: buildMomondoSearchUrl(input),
      kind: "search",
    },
    {
      slug: "kiwi",
      name: "Kiwi.com",
      category: "comparadores",
      url: buildKiwiSearchUrl(input),
      kind: "search",
    },
    {
      slug: "voopter",
      name: "Voopter",
      category: "comparadores",
      url: "https://www.voopter.com.br",
      kind: "homepage",
    },
    {
      slug: "trabber",
      name: "Trabber",
      category: "comparadores",
      url: "https://www.trabber.com.br",
      kind: "homepage",
    },
    {
      slug: "decolar",
      name: "Decolar",
      category: "otas",
      url: buildDecolarSearchUrl(input),
      kind: "search",
    },
    {
      slug: "expedia",
      name: "Expedia",
      category: "otas",
      url: buildExpediaSearchUrl(input),
      kind: "search",
    },
    {
      slug: "trip-com",
      name: "Trip.com",
      category: "otas",
      url: "https://br.trip.com/flights/",
      kind: "homepage",
    },
    {
      slug: "viajanet",
      name: "ViajaNet",
      category: "otas",
      url: "https://www.viajanet.com.br",
      kind: "homepage",
    },
    {
      slug: "cvc",
      name: "CVC",
      category: "otas",
      url: "https://www.cvc.com.br",
      kind: "homepage",
    },
    {
      slug: "latam",
      name: "LATAM",
      category: "companhias",
      url: buildLatamSearchUrl(input),
      kind: "search",
    },
    {
      slug: "gol",
      name: "GOL",
      category: "companhias",
      url: buildGolSearchUrl(input),
      kind: "search",
    },
    {
      slug: "azul",
      name: "Azul",
      category: "companhias",
      url: buildAzulSearchUrl(input),
      kind: "search",
    },
    {
      slug: "melhores-destinos",
      name: "Melhores Destinos",
      category: "outros",
      url: "https://www.melhoresdestinos.com.br",
      kind: "homepage",
    },
    {
      slug: "passagens-imperdiveis",
      name: "Passagens Imperdíveis",
      category: "outros",
      url: "https://passagensimperdiveis.com.br",
      kind: "homepage",
    },
    {
      slug: "vai-de-promo",
      name: "Vai de Promo",
      category: "outros",
      url: "https://vaidepromo.com.br",
      kind: "homepage",
    },
  ];
  return links;
}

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

export function toBookingLinkInput(opts: {
  origin: string;
  destination: string;
  departureDate: string | Date;
  returnDate?: string | Date | null;
  adults?: number;
  children?: number;
  infants?: number;
  cabinClass?: string;
}): BookingLinkInput {
  const departureDate =
    typeof opts.departureDate === "string"
      ? opts.departureDate
      : opts.departureDate.toISOString();
  const returnDate = opts.returnDate
    ? typeof opts.returnDate === "string"
      ? opts.returnDate
      : opts.returnDate.toISOString()
    : null;
  return {
    origin: opts.origin,
    destination: opts.destination,
    departureDate,
    returnDate,
    adults: opts.adults,
    children: opts.children,
    infants: opts.infants,
    cabinClass: opts.cabinClass,
  };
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
  return buildPublicBookingUrl(
    toBookingLinkInput({
      origin: opts.origin,
      destination: opts.destination,
      departureDate: opts.departureDateTime,
      returnDate: opts.returnDepartureDateTime,
      adults: opts.adults,
      cabinClass: opts.cabinClass,
    }),
  );
}
