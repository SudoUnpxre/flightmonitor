/**
 * Controlled Duffel → Orchestrator → DB → DealScore → Alerts pipeline.
 * Uses offline fixture by default (DUFFEL_USE_FIXTURE=true).
 * Does not enable continuous monitoring.
 */
import "dotenv/config";

process.env.DUFFEL_USE_FIXTURE = process.env.DUFFEL_USE_FIXTURE ?? "true";
process.env.PROVIDERS_ENABLED = process.env.PROVIDERS_ENABLED ?? "duffel";
process.env.DEBUG_NOTIFICATION_MODE = "true";

import { ProviderCategory, ProviderStatus } from "../../src/generated/prisma/client";
import { prisma } from "../../src/infrastructure/database/prisma";
import { enqueueSearchRun } from "../../src/infrastructure/queue/queues";
import { evaluateAlerts } from "../../src/modules/monitoring/alerts";
import { calculateDealScore } from "../../src/modules/pricing/deal-score";
import { runSearchPipeline } from "../../src/modules/searches/orchestrator";
import { resetProviderRegistryCache } from "../../src/providers/_base/registry";
import { searchDuffelFromFixture } from "../../src/providers/duffel/fixture";
import { DEFAULT_ALERT_RULES } from "../../src/types/flights";

async function ensureDemoUser() {
  const user = await prisma.user.findUnique({ where: { email: "demo@flightmonitor.local" } });
  if (!user) throw new Error("Seed demo user first: npm run db:seed");
  return user;
}

async function main() {
  resetProviderRegistryCache();
  const user = await ensureDemoUser();

  // Seed duffel provider row if missing
  await prisma.provider.upsert({
    where: { slug: "duffel" },
    create: {
      slug: "duffel",
      name: "Duffel Flights API",
      category: ProviderCategory.AGENCIAS_E_OTAS,
      enabled: true,
      status: ProviderStatus.AVAILABLE,
      capabilities: ["SEARCH_FLIGHTS"],
      envKey: "DUFFEL_API_TOKEN",
      url: "https://duffel.com",
    },
    update: { status: ProviderStatus.AVAILABLE, enabled: true },
  });

  const departure = new Date("2027-02-10T00:00:00.000Z");
  const search = await prisma.search.create({
    data: {
      userId: user.id,
      origin: "GYN",
      destination: "GRU",
      departureDate: departure,
      returnDate: new Date("2027-02-20T00:00:00.000Z"),
      adults: 1,
      cabinClass: "ECONOMY",
      currency: "BRL",
      targetPrice: 1000,
      monitoringEnabled: false,
      status: "ACTIVE",
      searchHash: `DEBUG_RUN=duffel-pipeline-${Date.now()}`,
      alertRules: DEFAULT_ALERT_RULES,
    },
  });

  // Prior history at 1500 to force drop/low alerts on fixture lowest ~903
  await prisma.priceHistory.createMany({
    data: [
      {
        searchId: search.id,
        providerSlug: "duffel",
        price: 1500,
        currency: "BRL",
        timestamp: new Date(Date.now() - 86_400_000),
      },
      {
        searchId: search.id,
        providerSlug: "duffel",
        price: 1400,
        currency: "BRL",
        timestamp: new Date(Date.now() - 43_200_000),
      },
    ],
  });

  console.log("=== Duffel fixture offers (pre-pipeline) ===");
  const fixtureOffers = searchDuffelFromFixture("ECONOMY");
  console.log(
    JSON.stringify(
      {
        count: fixtureOffers.length,
        lowest: fixtureOffers[0]?.totalPrice,
        airlines: [...new Set(fixtureOffers.map((o) => o.airline))],
      },
      null,
      2,
    ),
  );

  console.log("\n=== Run orchestrator (PROVIDERS_ENABLED=duffel, fixture) ===");
  const run = await runSearchPipeline(search.id, "debug-duffel-pipeline");
  console.log("Pipeline run:", run);

  const offers = await prisma.flightOffer.findMany({
    where: { searchId: search.id },
    include: { flight: true },
    orderBy: { totalPrice: "asc" },
  });
  const history = await prisma.priceHistory.findMany({
    where: { searchId: search.id, providerSlug: "duffel" },
    orderBy: { timestamp: "asc" },
  });
  const alerts = await prisma.alert.findMany({ where: { searchId: search.id } });
  const refreshed = await prisma.search.findUniqueOrThrow({ where: { id: search.id } });

  const deal = calculateDealScore({
    currentPrice: Number(refreshed.currentLowestPrice ?? 0),
    averagePrice: Number(refreshed.averagePrice ?? 0),
    historicalLowest: Number(refreshed.historicalLowestPrice ?? 0),
    previousPrice: 1500,
    stops: offers[0]?.flight.stops ?? 0,
    durationMinutes: offers[0]?.flight.durationMinutes,
    baggageIncluded: offers[0]?.baggageIncluded,
    departureDate: departure,
  });

  const alertEval = evaluateAlerts(
    {
      currentPrice: Number(refreshed.currentLowestPrice ?? 0),
      previousPrice: 1500,
      targetPrice: 1000,
      averagePrice: Number(refreshed.averagePrice ?? 1500),
      historicalLowest: Number(refreshed.historicalLowestPrice ?? 1500),
      dealScore: deal.score,
    },
    DEFAULT_ALERT_RULES,
  );

  console.log("\n=== Database ===");
  console.log(
    JSON.stringify(
      {
        offers: offers.length,
        lowestOffer: offers[0]
          ? {
              provider: offers[0].providerSlug,
              price: Number(offers[0].totalPrice),
              airline: offers[0].flight.airline,
              expiresAt: offers[0].expiresAt,
            }
          : null,
        historyPoints: history.length,
        dealScore: refreshed.lastDealScore,
        alertsStored: alerts.map((a) => a.type),
      },
      null,
      2,
    ),
  );

  console.log("\n=== Deal Score ===");
  console.log(JSON.stringify(deal, null, 2));

  console.log("\n=== Alert engine (fixture drop 1500→current) ===");
  console.log(JSON.stringify(alertEval.map((a) => a.type), null, 2));

  // Single worker job (search queue) — not continuous monitoring
  let workerEnqueued = false;
  try {
    await enqueueSearchRun(search.id, "debug-duffel-worker-once");
    workerEnqueued = true;
    console.log("\n=== Worker ===");
    console.log("Enqueued single search job (monitoring remains OFF)");
  } catch (error) {
    console.log("\n=== Worker ===");
    console.log(
      "SKIP/FAIL enqueue:",
      error instanceof Error ? error.message : String(error),
    );
  }

  console.log("\nDUFFEL PIPELINE SUMMARY");
  console.log(`SearchId: ${search.id}`);
  console.log(`Orchestrator: ${run.status}`);
  console.log(`Offers persisted: ${offers.length}`);
  console.log(`History points: ${history.length}`);
  console.log(`Deal score: ${deal.score} (${deal.classification})`);
  console.log(`Alert types: ${alertEval.map((a) => a.type).join(", ") || "none"}`);
  console.log(`Worker enqueue: ${workerEnqueued ? "OK" : "FAIL"}`);
  console.log("Monitoring: OFF (by design)");

  // Keep DEBUG_RUN search for inspection; comment cleanup optional
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
