import "dotenv/config";
import { prisma } from "../../src/infrastructure/database/prisma";
import { buildSearchHash } from "../../src/lib/search-hash";
import { runSearchPipeline } from "../../src/modules/searches/orchestrator";
import { DEFAULT_ALERT_RULES } from "../../src/types/flights";
import { record } from "./results";

async function main() {
  process.env.PROVIDERS_ENABLED = "mock";
  const user = await prisma.user.findUnique({
    where: { email: "demo@flightmonitor.local" },
  });
  if (!user) throw new Error("demo user missing");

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

  const cycles = process.env.DEBUG_STRESS_TEST === "true" ? 20 : 5;
  const memBefore = process.memoryUsage().heapUsed;

  const search = await prisma.search.create({
    data: {
      userId: user.id,
      origin: "GYN",
      destination: "GRU",
      departureDate: new Date("2027-06-01T00:00:00.000Z"),
      returnDate: new Date("2027-06-10T00:00:00.000Z"),
      adults: 1,
      searchHash: buildSearchHash({
        origin: "GYN",
        destination: "GRU",
        departureDate: "2027-06-01",
        returnDate: "2027-06-10",
        adults: 1,
        children: 0,
        infants: 0,
        cabinClass: "ECONOMY",
        directOnly: false,
        checkedBaggage: false,
        currency: "BRL",
      }),
      alertRules: DEFAULT_ALERT_RULES,
      monitoringEnabled: true,
      monitoringInterval: 30,
    },
  });

  let ok = 0;
  let fail = 0;
  for (let i = 0; i < cycles; i++) {
    try {
      const r = await runSearchPipeline(search.id, `stress-${i}`);
      if (r.status === "SUCCESS" || r.status === "PARTIAL_SUCCESS") ok += 1;
      else fail += 1;
    } catch {
      fail += 1;
    }
  }

  // concurrency: 10 searches
  const concurrent = await Promise.all(
    Array.from({ length: 10 }).map(async (_, i) => {
      const dest = i % 2 === 0 ? "GRU" : "CGH";
      const s = await prisma.search.create({
        data: {
          userId: user.id,
          origin: "GYN",
          destination: dest,
          departureDate: new Date("2027-07-01T00:00:00.000Z"),
          adults: 1,
          searchHash: `stress-c-${Date.now()}-${i}`,
          alertRules: DEFAULT_ALERT_RULES,
        },
      });
      try {
        const r = await runSearchPipeline(s.id, `concurrent-${i}`);
        return r.status;
      } catch (e) {
        return e instanceof Error ? e.message : "error";
      }
    }),
  );

  const memAfter = process.memoryUsage().heapUsed;
  const growthMb = (memAfter - memBefore) / (1024 * 1024);

  record({
    id: "stress-cycles",
    name: `Stress ${cycles} mock cycles`,
    status: fail === 0 ? "PASS" : fail < cycles / 2 ? "WARNING" : "FAIL",
    evidence: JSON.stringify({ cycles, ok, fail, growthMb: Number(growthMb.toFixed(2)) }),
    file: "scripts/debug/stress.ts",
  });

  record({
    id: "stress-concurrency",
    name: "10 concurrent searches",
    status: concurrent.every((c) => c === "SUCCESS" || c === "PARTIAL_SUCCESS")
      ? "PASS"
      : "WARNING",
    evidence: JSON.stringify(concurrent),
    file: "scripts/debug/stress.ts",
  });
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
