import "dotenv/config";
import bcrypt from "bcryptjs";
import { readFileSync } from "fs";
import path from "path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, ProviderCategory, ProviderStatus } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

interface ListaEntry {
  slug: string;
  name: string;
  url?: string | null;
  envKey?: string;
  status: string;
  capabilities: string[];
}

interface ListaJson {
  categories: Record<string, ListaEntry[]>;
  internal: ListaEntry[];
}

function mapCategory(key: string): ProviderCategory {
  switch (key) {
    case "comparadores_populares":
      return ProviderCategory.COMPARADORES_POPULARES;
    case "sites_menos_conhecidos":
      return ProviderCategory.SITES_MENOS_CONHECIDOS;
    case "alertas_e_promocoes":
      return ProviderCategory.ALERTAS_E_PROMOCOES;
    case "agencias_e_otas":
      return ProviderCategory.AGENCIAS_E_OTAS;
    case "companhias_aereas":
      return ProviderCategory.COMPANHIAS_AEREAS;
    case "programas_de_milhas":
      return ProviderCategory.PROGRAMAS_DE_MILHAS;
    case "ferramentas_de_rotas":
      return ProviderCategory.FERRAMENTAS_DE_ROTAS;
    case "internal":
      return ProviderCategory.INTERNAL;
    default:
      return ProviderCategory.SITES_MENOS_CONHECIDOS;
  }
}

function mapStatus(status: string, slug: string): ProviderStatus {
  if (slug === "mock") return ProviderStatus.AVAILABLE;
  if (slug === "duffel") {
    const enabled = process.env.DUFFEL_ENABLED === "true";
    const token = Boolean(process.env.DUFFEL_API_TOKEN?.trim());
    return enabled && token ? ProviderStatus.AVAILABLE : ProviderStatus.NOT_CONFIGURED;
  }
  switch (status) {
    case "available":
      return ProviderStatus.AVAILABLE;
    case "unavailable":
      return ProviderStatus.UNAVAILABLE;
    default:
      return ProviderStatus.NOT_CONFIGURED;
  }
}

async function main() {
  const lista = JSON.parse(
    readFileSync(path.join(process.cwd(), "Lista.json"), "utf8"),
  ) as ListaJson;

  for (const entry of lista.internal) {
    await prisma.provider.upsert({
      where: { slug: entry.slug },
      create: {
        slug: entry.slug,
        name: entry.name,
        category: ProviderCategory.INTERNAL,
        url: entry.url ?? null,
        enabled: true,
        status: mapStatus(entry.status, entry.slug),
        capabilities: entry.capabilities,
        envKey: entry.envKey ?? null,
      },
      update: {
        name: entry.name,
        status: mapStatus(entry.status, entry.slug),
        capabilities: entry.capabilities,
      },
    });
  }

  for (const [category, entries] of Object.entries(lista.categories)) {
    for (const entry of entries) {
      await prisma.provider.upsert({
        where: { slug: entry.slug },
        create: {
          slug: entry.slug,
          name: entry.name,
          category: mapCategory(category),
          url: entry.url ?? null,
          enabled: true,
          status: mapStatus(entry.status, entry.slug),
          capabilities: entry.capabilities,
          envKey: entry.envKey ?? null,
        },
        update: {
          name: entry.name,
          category: mapCategory(category),
          url: entry.url ?? null,
          status: mapStatus(entry.status, entry.slug),
          capabilities: entry.capabilities,
          envKey: entry.envKey ?? null,
        },
      });
    }
  }

  const passwordHash = await bcrypt.hash("Monitor@123", 12);
  await prisma.user.upsert({
    where: { email: "demo@flightmonitor.local" },
    create: {
      email: "demo@flightmonitor.local",
      name: "Demo User",
      passwordHash,
      role: "ADMIN",
      notificationPreferences: {
        create: [
          { channel: "IN_APP", enabled: true },
          { channel: "EMAIL", enabled: true },
          { channel: "WEB_PUSH", enabled: false },
        ],
      },
    },
    update: {
      passwordHash,
      role: "ADMIN",
    },
  });

  console.log("Seed OK — demo@flightmonitor.local / Monitor@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
