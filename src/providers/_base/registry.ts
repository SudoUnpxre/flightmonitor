import listaJson from "../../../Lista.json";
import { getDebugProviders } from "@/providers/debug";
import { duffelFlightProvider } from "@/providers/duffel";
import { mockFlightProvider } from "@/providers/mock";
import { createStubProvider } from "@/providers/_base/stub";
import {
  capabilitiesFromList,
  type FlightSearchProvider,
  type ProviderCategorySlug,
} from "@/providers/_base/types";

interface ListaEntry {
  slug: string;
  name: string;
  url?: string | null;
  api?: string | null;
  envKey?: string;
  status: string;
  capabilities: string[];
}

interface ListaJson {
  categories: Record<string, ListaEntry[]>;
  internal: ListaEntry[];
}

let cached: FlightSearchProvider[] | null = null;

function loadLista(): ListaJson {
  return listaJson as ListaJson;
}

export function getProviderRegistry(): FlightSearchProvider[] {
  if (cached) return cached;

  const lista = loadLista();
  const providers: FlightSearchProvider[] = [
    mockFlightProvider,
    duffelFlightProvider,
    ...getDebugProviders(),
  ];

  for (const [category, entries] of Object.entries(lista.categories)) {
    for (const entry of entries) {
      if (entry.slug === "mock" || entry.slug === "duffel") continue;
      providers.push(
        createStubProvider({
          id: entry.slug,
          name: entry.name,
          category: category as ProviderCategorySlug,
          capabilities: capabilitiesFromList(entry.capabilities ?? []),
          envKey: entry.envKey,
        }),
      );
    }
  }

  cached = providers;
  return providers;
}

export function getExecutableProviders(): FlightSearchProvider[] {
  const enabledRaw = process.env.PROVIDERS_ENABLED?.trim();
  const all = getProviderRegistry();

  if (enabledRaw) {
    const allowed = new Set(
      enabledRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    return all.filter((p) => allowed.has(p.id) && p.status === "AVAILABLE");
  }

  const mode = (process.env.PROVIDER_MODE ?? "mock").toLowerCase();
  if (mode === "mock") {
    return all.filter((p) => p.id === "mock");
  }

  return all.filter(
    (p) =>
      p.capabilities.searchFlights &&
      (p.status === "AVAILABLE" || p.id === "mock") &&
      !p.id.startsWith("debug-"),
  );
}

export function getProviderById(id: string): FlightSearchProvider | undefined {
  return getProviderRegistry().find((p) => p.id === id);
}

export function resetProviderRegistryCache() {
  cached = null;
}
