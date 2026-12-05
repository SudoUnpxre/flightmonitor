import { prisma } from "@/infrastructure/database/prisma";
import { ProviderCategory, ProviderStatus } from "@/generated/prisma/client";

/** Garante providers mínimos no DB (seed pode não ter rodado no Render). */
export async function ensureCoreProviders(): Promise<void> {
  await prisma.provider.upsert({
    where: { slug: "mock" },
    create: {
      slug: "mock",
      name: "Mock Flight Provider",
      category: ProviderCategory.INTERNAL,
      enabled: true,
      status: ProviderStatus.AVAILABLE,
      capabilities: ["SEARCH_FLIGHTS", "FLEXIBLE_DATES", "PRICE_ALERTS"],
    },
    update: {
      enabled: true,
      status: ProviderStatus.AVAILABLE,
    },
  });

  const duffelReady =
    process.env.DUFFEL_ENABLED === "true" && Boolean(process.env.DUFFEL_API_TOKEN?.trim());

  await prisma.provider.upsert({
    where: { slug: "duffel" },
    create: {
      slug: "duffel",
      name: "Duffel Flights API",
      category: ProviderCategory.INTERNAL,
      url: "https://duffel.com",
      enabled: true,
      status: duffelReady ? ProviderStatus.AVAILABLE : ProviderStatus.NOT_CONFIGURED,
      capabilities: ["SEARCH_FLIGHTS"],
      envKey: "DUFFEL_API_TOKEN",
    },
    update: {
      status: duffelReady ? ProviderStatus.AVAILABLE : ProviderStatus.NOT_CONFIGURED,
    },
  });
}
