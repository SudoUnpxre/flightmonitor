import "dotenv/config";
import {
  getDuffelToken,
  isDuffelEnabled,
  maskTokenPresent,
  pingDuffelAuth,
  searchDuffelFlights,
} from "../../src/providers/duffel";
import { buildOfferRequestBody } from "../../src/providers/duffel/mapper";
import type { FlightSearchRequest } from "../../src/types/flights";

function section(title: string, lines: Record<string, string | number | boolean | null>) {
  console.log(`\n${title}`);
  for (const [k, v] of Object.entries(lines)) {
    console.log(`${k}: ${v}`);
  }
}

async function main() {
  console.log("DUFFEL DEBUG");
  const token = getDuffelToken();
  const enabled = isDuffelEnabled();

  section("Configuration", {
    DUFFEL_ENABLED: enabled,
    DUFFEL_ENVIRONMENT: process.env.DUFFEL_ENVIRONMENT ?? "unset",
    token: maskTokenPresent(token),
    timeoutMs: process.env.DUFFEL_TIMEOUT_MS ?? "45000",
    rateLimit: process.env.DUFFEL_RATE_LIMIT ?? "10",
  });

  if (!enabled) {
    section("Result", {
      Authentication: "SKIPPED",
      Connection: "SKIPPED",
      Search: "SKIPPED",
      note: "Set DUFFEL_ENABLED=true and DUFFEL_API_TOKEN to run live search",
    });
    process.exit(0);
  }

  if (!token) {
    section("Result", {
      Authentication: "FAIL",
      Connection: "FAIL",
      Search: "FAIL",
      error: "DUFFEL_API_TOKEN missing",
    });
    process.exit(1);
  }

  const auth = await pingDuffelAuth();
  section("Authentication", {
    status: auth.ok ? "OK" : "FAIL",
    http: auth.status,
    message: auth.message,
  });

  if (!auth.ok) {
    section("Result", {
      Authentication: "FAIL",
      Connection: "FAIL",
      Search: "FAIL",
      error: auth.message === "AUTHENTICATION_ERROR" ? "AUTHENTICATION_ERROR" : auth.message,
    });
    process.exit(1);
  }

  const departureDate = process.env.DUFFEL_DEBUG_DEPARTURE ?? "2027-03-15";
  const request: FlightSearchRequest = {
    origin: process.env.DUFFEL_DEBUG_ORIGIN ?? "GYN",
    destination: process.env.DUFFEL_DEBUG_DESTINATION ?? "GRU",
    departureDate,
    returnDate: process.env.DUFFEL_DEBUG_RETURN || null,
    adults: 1,
    children: 0,
    infants: 0,
    cabinClass: "ECONOMY",
    directOnly: false,
    checkedBaggage: false,
    currency: "BRL",
  };

  // Validate local mapping before network call
  buildOfferRequestBody(request);

  const started = Date.now();
  try {
    const results = await searchDuffelFlights(request);
    const duration = Date.now() - started;
    const lowest = results[0]?.totalPrice ?? null;
    const currency = results[0]?.currency ?? "—";

    section("Search", {
      status: "SUCCESS",
      origin: request.origin,
      destination: request.destination,
      departureDate: request.departureDate,
    });
    section("Normalization", {
      Offers: results.length,
      Normalized: results.length,
      Lowest: lowest != null ? `${currency} ${lowest}` : "—",
      Currency: currency,
      Duration: `${duration} ms`,
    });

    if (results[0]) {
      const r = results[0];
      console.log("\nLowest offer sample (no secrets):");
      console.log(
        JSON.stringify(
          {
            airline: r.airline,
            flightNumber: r.flightNumber,
            operatingCarrier: r.operatingCarrier,
            stops: r.stops,
            totalPrice: r.totalPrice,
            currency: r.currency,
            expiresAt: r.expiresAt,
            bookingUrl: r.bookingUrl,
            providerResultId: r.providerResultId,
          },
          null,
          2,
        ),
      );
    }

    console.log("\nDUFFEL DEBUG SUMMARY");
    console.log("Configuration: OK");
    console.log("Authentication: OK");
    console.log("Search: SUCCESS");
    console.log(`Offers: ${results.length}`);
    console.log(`Normalized: ${results.length}`);
    console.log(`Lowest: ${lowest != null ? `${currency} ${lowest}` : "—"}`);
    console.log(`Currency: ${currency}`);
    console.log(`Duration: ${duration} ms`);
    process.exit(0);
  } catch (error) {
    const duration = Date.now() - started;
    const message = error instanceof Error ? error.message : String(error);
    const safe = message.replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]");
    section("Search", {
      status: "FAIL",
      error: safe,
      Duration: `${duration} ms`,
    });
    console.log("\nDUFFEL DEBUG SUMMARY");
    console.log("Configuration: OK");
    console.log("Authentication: OK");
    console.log("Search: FAIL");
    console.log(`Error: ${safe}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
