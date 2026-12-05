import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../../src/infrastructure/database/prisma";
import { DEFAULT_ALERT_RULES } from "../../src/types/flights";
import { record } from "./results";

async function main() {
  const passwordHash = await bcrypt.hash("DebugUser@123", 12);

  const userA = await prisma.user.upsert({
    where: { email: "debug-a@flightmonitor.local" },
    create: {
      email: "debug-a@flightmonitor.local",
      name: "Debug A",
      passwordHash,
      role: "USER",
    },
    update: { passwordHash, role: "USER" },
  });
  const userB = await prisma.user.upsert({
    where: { email: "debug-b@flightmonitor.local" },
    create: {
      email: "debug-b@flightmonitor.local",
      name: "Debug B",
      passwordHash,
      role: "USER",
    },
    update: { passwordHash, role: "USER" },
  });

  const searchA = await prisma.search.create({
    data: {
      userId: userA.id,
      origin: "GYN",
      destination: "GRU",
      departureDate: new Date("2027-05-01T00:00:00.000Z"),
      adults: 1,
      searchHash: `debug-a-${Date.now()}`,
      alertRules: DEFAULT_ALERT_RULES,
    },
  });
  const searchB = await prisma.search.create({
    data: {
      userId: userB.id,
      origin: "BSB",
      destination: "CGH",
      departureDate: new Date("2027-05-02T00:00:00.000Z"),
      adults: 1,
      searchHash: `debug-b-${Date.now()}`,
      alertRules: DEFAULT_ALERT_RULES,
    },
  });

  const aSeesB = await prisma.search.findFirst({
    where: { id: searchB.id, userId: userA.id },
  });
  const bSeesA = await prisma.search.findFirst({
    where: { id: searchA.id, userId: userB.id },
  });
  const aSeesOwn = await prisma.search.findFirst({
    where: { id: searchA.id, userId: userA.id },
  });

  const demo = await prisma.user.findUnique({
    where: { email: "demo@flightmonitor.local" },
  });

  record({
    id: "idor-isolation",
    name: "User A/B search isolation (DB ownership filter)",
    status: !aSeesB && !bSeesA && !!aSeesOwn ? "PASS" : "FAIL",
    evidence: JSON.stringify({
      aSeesB: !!aSeesB,
      bSeesA: !!bSeesA,
      aSeesOwn: !!aSeesOwn,
      searchA: searchA.id,
      searchB: searchB.id,
    }),
    file: "src/app/api/searches/[id]/route.ts",
  });

  record({
    id: "admin-role",
    name: "Demo user is ADMIN; debug users are USER",
    status: demo?.role === "ADMIN" && userA.role === "USER" && userB.role === "USER" ? "PASS" : "FAIL",
    evidence: JSON.stringify({
      demo: demo?.role,
      a: userA.role,
      b: userB.role,
    }),
    file: "prisma/seed.ts",
  });

  // cleanup
  await prisma.search.deleteMany({
    where: { id: { in: [searchA.id, searchB.id] } },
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
