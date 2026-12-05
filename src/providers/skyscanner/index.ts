import { createStubProvider } from "@/providers/_base/stub";
import { capabilitiesFromList } from "@/providers/_base/types";

/** Stub — integração live exige parceria/API key autorizada. */
export const skyscannerProvider = createStubProvider({
  id: "skyscanner",
  name: "Skyscanner",
  category: "comparadores_populares",
  capabilities: capabilitiesFromList(["SEARCH_FLIGHTS", "PRICE_ALERTS", "FLEXIBLE_DATES"]),
  envKey: "SKYSCANNER_API_KEY",
});
