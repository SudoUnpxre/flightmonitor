import "dotenv/config";
import { prisma } from "../src/infrastructure/database/prisma";
import { buildSearchHash } from "../src/lib/search-hash";
import { runSearchPipeline } from "../src/modules/searches/orchestrator";
import { DEFAULT_ALERT_RULES } from "../src/types/flights";

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: "demo@flightmonitor.local" },
  });
  if (!user) throw new Error("Demo user missing — run npm run db:seed");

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
      cabinClass: "ECONOMY",
      currency: "BRL",
      targetPrice: 1000,
      maxPrice: 1200,
      monitoringEnabled: true,
      monitoringInterval: 30,
      searchHash,
      alertRules: DEFAULT_ALERT_RULES,
    },
  });

  const result = await runSearchPipeline(search.id, "smoke");
  const offers = await prisma.flightOffer.count({ where: { searchId: search.id } });
  const history = await prisma.priceHistory.count({ where: { searchId: search.id } });
  const updated = await prisma.search.findUnique({ where: { id: search.id } });

  console.log(
    JSON.stringify(
      {
        searchId: search.id,
        run: result,
        offers,
        history,
        currentLowestPrice: updated?.currentLowestPrice,
        dealScore: updated?.lastDealScore,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
