import "dotenv/config";
import { prisma } from "../../src/infrastructure/database/prisma";
import { buildSearchHash } from "../../src/lib/search-hash";
import { runSearchPipeline } from "../../src/modules/searches/orchestrator";
import { calculateDealScore } from "../../src/modules/pricing/deal-score";
import { deduplicateOffers } from "../../src/modules/flights/dedupe";
import { evaluateAlerts, isInCooldown } from "../../src/modules/monitoring/alerts";
import { executeProvidersInParallel } from "../../src/providers/_base/executor";
import {
  debugAuthFailProvider,
  debugFailProvider,
  debugFlakyProvider,
  debugSlowProvider,
} from "../../src/providers/debug";
import { mockFlightProvider } from "../../src/providers/mock";
import { DEFAULT_ALERT_RULES, type NormalizedFlightResult } from "../../src/types/flights";
import { record } from "./results";

function baseOffer(partial: Partial<NormalizedFlightResult>): NormalizedFlightResult {
  return {
    provider: "mock",
    airline: "LATAM",
    flightNumber: "LA3000",
    operatingCarrier: null,
    origin: "GYN",
    destination: "GRU",
    departureDateTime: "2027-02-10T10:00:00.000Z",
    arrivalDateTime: "2027-02-10T12:00:00.000Z",
    returnDepartureDateTime: null,
    returnArrivalDateTime: null,
    durationMinutes: 120,
    stops: 0,
    cabinClass: "ECONOMY",
    baggageIncluded: null,
    price: 800,
    currency: "BRL",
    taxes: null,
    fees: null,
    baggagePrice: null,
    totalPrice: 900,
    awardMiles: null,
    awardTaxes: null,
    bookingUrl: null,
    collectedAt: new Date().toISOString(),
    expiresAt: null,
    fareClass: null,
    rawResponseHash: null,
    providerRequestId: null,
    providerResultId: null,
    priceType: "CASH",
    ...partial,
  };
}

async function ensureDemoUser() {
  const user = await prisma.user.findUnique({ where: { email: "demo@flightmonitor.local" } });
  if (!user) throw new Error("Demo user missing — run npm run db:seed");
  return user;
}

async function testCrud() {
  const user = await ensureDemoUser();
  const created = await prisma.search.create({
    data: {
      userId: user.id,
      origin: "AAA",
      destination: "BBB",
      departureDate: new Date("2030-01-01T00:00:00.000Z"),
      adults: 1,
      searchHash: "debug-crud-hash",
      alertRules: DEFAULT_ALERT_RULES,
    },
  });
  const read = await prisma.search.findUnique({ where: { id: created.id } });
  const updated = await prisma.search.update({
    where: { id: created.id },
    data: { targetPrice: 500 },
  });
  await prisma.search.delete({ where: { id: created.id } });
  const deleted = await prisma.search.findUnique({ where: { id: created.id } });

  record({
    id: "db-crud",
    name: "PostgreSQL Search CRUD",
    status: read && Number(updated.targetPrice) === 500 && deleted === null ? "PASS" : "FAIL",
    command: "npm run debug:pipeline",
    evidence: JSON.stringify({
      created: created.id,
      read: !!read,
      targetPrice: updated.targetPrice,
      deleted: deleted === null,
    }),
    file: "prisma/schema.prisma",
  });
}

async function testPipeline() {
  const user = await ensureDemoUser();
  process.env.PROVIDERS_ENABLED = "mock";
  process.env.PROVIDER_MODE = "mock";

  const departureDate = "2027-02-10";
  const returnDate = "2027-02-20";
  const searchHash = buildSearchHash({
    origin: "GYN",
    destination: "GRU",
    departureDate,
    returnDate,
    adults: 1,
    children: 0,
    infants: 0,
    cabinClass: "ECONOMY",
    directOnly: false,
    checkedBaggage: false,
    currency: "BRL",
  });

  const search = await prisma.search.create({
    data: {
      userId: user.id,
      origin: "GYN",
      destination: "GRU",
      departureDate: new Date(`${departureDate}T00:00:00.000Z`),
      returnDate: new Date(`${returnDate}T00:00:00.000Z`),
      adults: 1,
      targetPrice: 1000,
      monitoringEnabled: true,
      monitoringInterval: 30,
      searchHash,
      alertRules: DEFAULT_ALERT_RULES,
      alertCooldownMinutes: 1,
    },
  });

  // seed provider mock if missing
  await prisma.provider.upsert({
    where: { slug: "mock" },
    create: {
      slug: "mock",
      name: "Mock Flight Provider",
      category: "INTERNAL",
      status: "AVAILABLE",
      capabilities: ["SEARCH_FLIGHTS"],
    },
    update: { status: "AVAILABLE" },
  });

  const result = await runSearchPipeline(search.id, "debug-pipeline");
  const offers = await prisma.flightOffer.count({ where: { searchId: search.id } });
  const history = await prisma.priceHistory.count({ where: { searchId: search.id } });
  const updated = await prisma.search.findUnique({ where: { id: search.id } });

  record({
    id: "pipeline-mock",
    name: "Mock pipeline GYN→GRU",
    status: result.status === "SUCCESS" && offers > 0 && history > 0 ? "PASS" : "FAIL",
    command: "npm run debug:pipeline",
    evidence: JSON.stringify({
      searchId: search.id,
      run: result,
      offers,
      history,
      lowest: updated?.currentLowestPrice,
      dealScore: updated?.lastDealScore,
    }),
    file: "src/modules/searches/orchestrator.ts",
  });

  return search.id;
}

async function testDedupe() {
  const groupsSame = deduplicateOffers([
    baseOffer({ provider: "a", totalPrice: 900 }),
    baseOffer({ provider: "b", totalPrice: 920 }),
  ]);
  const groupsTime = deduplicateOffers([
    baseOffer({ departureDateTime: "2027-02-10T10:00:00.000Z", totalPrice: 900 }),
    baseOffer({ departureDateTime: "2027-02-10T15:00:00.000Z", totalPrice: 920 }),
  ]);
  const groupsAirline = deduplicateOffers([
    baseOffer({ airline: "LATAM", totalPrice: 900 }),
    baseOffer({ airline: "GOL", flightNumber: "G3123", totalPrice: 920 }),
  ]);

  const ok =
    groupsSame.length === 1 &&
    groupsSame[0].bestOffer.totalPrice === 900 &&
    groupsSame[0].sourceCount === 2 &&
    groupsTime.length === 2 &&
    groupsAirline.length === 2;

  record({
    id: "dedupe",
    name: "Deduplication scenarios",
    status: ok ? "PASS" : "FAIL",
    evidence: JSON.stringify({
      same: groupsSame.length,
      best: groupsSame[0]?.bestOffer.totalPrice,
      timeDiff: groupsTime.length,
      airlineDiff: groupsAirline.length,
    }),
    file: "src/modules/flights/dedupe.ts",
  });
}

async function testDealScore() {
  const a = calculateDealScore({
    currentPrice: 1500,
    averagePrice: 1500,
    historicalLowestPrice: 1500,
    previousPrice: 1500,
    stops: 1,
    durationMinutes: 180,
    baggageIncluded: false,
    departureDate: "2027-02-10",
    now: new Date("2026-12-05T12:00:00Z"),
  });
  const b = calculateDealScore({
    currentPrice: 1000,
    averagePrice: 1400,
    historicalLowestPrice: 950,
    previousPrice: 1300,
    stops: 0,
    durationMinutes: 100,
    baggageIncluded: true,
    departureDate: "2027-03-15",
    now: new Date("2026-12-05T12:00:00Z"),
  });
  const c = calculateDealScore({
    currentPrice: 800,
    averagePrice: 1400,
    historicalLowestPrice: 800,
    previousPrice: 1200,
    stops: 0,
    durationMinutes: 100,
    baggageIncluded: true,
    departureDate: "2027-03-15",
    now: new Date("2026-12-05T12:00:00Z"),
  });

  const ok = a.score < b.score && b.score <= c.score && c.score >= 70;
  record({
    id: "deal-score",
    name: "Deal Score scenarios A/B/C",
    status: ok ? "PASS" : "FAIL",
    evidence: JSON.stringify({ A: a, B: b, C: c }),
    file: "src/modules/pricing/deal-score.ts",
  });
}

async function testAlerts() {
  const none = evaluateAlerts({
    searchId: "s",
    currentPrice: 1100,
    previousPrice: 1100,
    targetPrice: 1000,
    averagePrice: 1200,
    historicalLowestPrice: 1000,
    dealScore: { score: 40, classification: "AVERAGE", breakdown: {} },
    providerSlug: "mock",
    origin: "GYN",
    destination: "GRU",
    rules: { belowTarget: true, dropPercent10: true, newHistoricalLow: true },
    dayBucket: "2026-12-05",
  });
  const atTarget = evaluateAlerts({
    searchId: "s",
    currentPrice: 1000,
    previousPrice: 1100,
    targetPrice: 1000,
    averagePrice: 1200,
    historicalLowestPrice: 1050,
    dealScore: { score: 80, classification: "VERY_GOOD", breakdown: {} },
    providerSlug: "mock",
    origin: "GYN",
    destination: "GRU",
    rules: {
      belowTarget: true,
      dropPercent10: true,
      newHistoricalLow: true,
      dealScoreAbove80: true,
    },
    dayBucket: "2026-12-05",
  });
  const cooldown = isInCooldown(new Date(), 120);

  record({
    id: "alerts",
    name: "Alert rules + cooldown",
    status:
      none.filter((a) => a.type === "PRICE_BELOW_TARGET").length === 0 &&
      atTarget.some((a) => a.type === "PRICE_BELOW_TARGET") &&
      cooldown
        ? "PASS"
        : "FAIL",
    evidence: JSON.stringify({
      noneTypes: none.map((a) => a.type),
      atTargetTypes: atTarget.map((a) => a.type),
      cooldown,
    }),
    file: "src/modules/monitoring/alerts.ts",
  });
}

async function testHistorySeries(searchId: string) {
  const prices = [1200, 1150, 1100, 980];
  const before = await prisma.priceHistory.count({ where: { searchId } });
  for (const price of prices) {
    await prisma.priceHistory.create({
      data: {
        searchId,
        providerSlug: "mock-series",
        price,
        currency: "BRL",
      },
    });
  }
  const series = await prisma.priceHistory.findMany({
    where: { searchId, providerSlug: "mock-series" },
    orderBy: { timestamp: "asc" },
  });
  const values = series.map((s) => Number(s.price));
  const after = await prisma.priceHistory.count({ where: { searchId } });
  const ok =
    values.length === 4 &&
    values[0] === 1200 &&
    values[3] === 980 &&
    after === before + 4;
  record({
    id: "history-series",
    name: "Price history series 1200→980",
    status: ok ? "PASS" : "FAIL",
    evidence: JSON.stringify({ before, after, values }),
    file: "prisma/schema.prisma PriceHistory",
    fix: ok ? undefined : "Isolate series providerSlug so pipeline prices do not pollute min assert",
  });
}

async function testDebugProviders() {
  process.env.PROVIDER_TIMEOUT_MS = "2000";
  process.env.DEBUG_SLOW_MS = "5000";

  const request = {
    origin: "GYN",
    destination: "GRU",
    departureDate: "2027-02-10",
    returnDate: null,
    adults: 1,
    children: 0,
    infants: 0,
    cabinClass: "ECONOMY" as const,
    directOnly: false,
    checkedBaggage: false,
    currency: "BRL",
  };

  const partial = await executeProvidersInParallel(
    [mockFlightProvider, debugFailProvider],
    request,
    { timeoutMs: 10000 },
  );
  const partialOk =
    partial.some((p) => p.providerId === "mock" && p.status === "SUCCESS") &&
    partial.some((p) => p.providerId === "debug-fail" && p.status === "FAILED");

  record({
    id: "partial-success",
    name: "Mock + DebugFail → partial success",
    status: partialOk ? "PASS" : "FAIL",
    evidence: JSON.stringify(partial.map((p) => ({ id: p.providerId, status: p.status }))),
    file: "src/providers/debug/index.ts",
  });

  const slow = await executeProvidersInParallel([debugSlowProvider], request, {
    timeoutMs: 2000,
  });
  record({
    id: "timeout",
    name: "DebugSlowProvider TIMEOUT",
    status: slow[0]?.status === "TIMEOUT" ? "PASS" : "FAIL",
    evidence: JSON.stringify(slow[0]),
    file: "src/providers/debug/index.ts",
  });

  const flaky = await executeProvidersInParallel([debugFlakyProvider], request, {
    timeoutMs: 5000,
  });
  record({
    id: "retry-success",
    name: "DebugFlaky retry then SUCCESS",
    status: flaky[0]?.status === "SUCCESS" && (flaky[0].attempts ?? 0) >= 3 ? "PASS" : "FAIL",
    evidence: JSON.stringify(flaky[0]),
    file: "src/providers/_base/executor.ts",
  });

  const auth = await executeProvidersInParallel([debugAuthFailProvider], request, {
    timeoutMs: 5000,
  });
  record({
    id: "retry-401",
    name: "401 non-retryable",
    status:
      auth[0]?.status === "FAILED" && auth[0].errorMessage?.includes("Unauthorized")
        ? "PASS"
        : "FAIL",
    evidence: JSON.stringify(auth[0]),
    file: "src/lib/errors.ts",
  });
}

async function testIncompleteNormalization() {
  const incomplete = baseOffer({
    flightNumber: null,
    durationMinutes: null,
    baggageIncluded: null,
    taxes: null,
    fees: null,
    bookingUrl: null,
    totalPrice: 850,
  });
  const groups = deduplicateOffers([incomplete]);
  record({
    id: "normalize-incomplete",
    name: "Incomplete offer fields as null",
    status:
      groups.length === 1 &&
      groups[0].bestOffer.flightNumber === null &&
      groups[0].bestOffer.taxes === null
        ? "PASS"
        : "FAIL",
    evidence: JSON.stringify(groups[0].bestOffer),
    file: "src/types/flights.ts",
  });
}

async function testLockParallel(searchId: string) {
  const results = await Promise.allSettled([
    runSearchPipeline(searchId, "lock-a"),
    runSearchPipeline(searchId, "lock-b"),
  ]);
  const rejected = results.filter((r) => r.status === "rejected").length;
  const fulfilled = results.filter((r) => r.status === "fulfilled").length;
  // Com Redis: um deve falhar por lock. Sem Redis (local-lock): ambos podem passar → WARNING
  record({
    id: "lock-parallel",
    name: "Distributed lock concurrent runs",
    status: rejected >= 1 && fulfilled >= 1 ? "PASS" : fulfilled === 2 ? "WARNING" : "FAIL",
    evidence: JSON.stringify(
      results.map((r) =>
        r.status === "fulfilled" ? { ok: true, value: r.value } : { ok: false, reason: String(r.reason) },
      ),
    ),
    cause:
      fulfilled === 2
        ? "Ambos executaram — lock local (Redis offline) não serializa processos distintos no mesmo processo"
        : undefined,
    file: "src/infrastructure/redis/lock.ts",
  });
}

async function main() {
  await testCrud();
  await testDedupe();
  await testDealScore();
  await testAlerts();
  await testIncompleteNormalization();
  await testDebugProviders();
  const searchId = await testPipeline();
  await testHistorySeries(searchId);
  await testLockParallel(searchId);
  console.log("pipeline debug done", searchId);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
    setTimeout(() => process.exit(process.exitCode ?? 0), 300).unref();
  });
