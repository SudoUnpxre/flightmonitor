import type {
  FlightSearchRequest,
  NormalizedFlightResult,
  ProviderCapabilities,
  ProviderHealth,
  ProviderRuntimeStatus,
} from "@/types/flights";
import {
  ProviderNotConfiguredError,
  type FlightSearchProvider,
  type ProviderCategorySlug,
} from "./types";

export function createStubProvider(opts: {
  id: string;
  name: string;
  category: ProviderCategorySlug;
  capabilities: ProviderCapabilities;
  envKey?: string | null;
}): FlightSearchProvider {
  const configured = opts.envKey ? Boolean(process.env[opts.envKey]?.trim()) : false;
  const status: ProviderRuntimeStatus = configured ? "AVAILABLE" : "NOT_CONFIGURED";

  return {
    id: opts.id,
    name: opts.name,
    category: opts.category,
    capabilities: opts.capabilities,
    status,
    async search(_request: FlightSearchRequest): Promise<NormalizedFlightResult[]> {
      throw new ProviderNotConfiguredError(
        opts.id,
        configured
          ? `Provider ${opts.id} has credentials but no authorized integration implemented yet`
          : `Provider ${opts.id} is not configured (missing API/credentials)`,
      );
    },
    async healthCheck(): Promise<ProviderHealth> {
      return {
        status,
        message: configured
          ? "Credentials present; live adapter not implemented"
          : "Not configured — no public/authorized API wired",
        checkedAt: new Date().toISOString(),
      };
    },
  };
}
