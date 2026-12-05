import { createStubProvider } from "@/providers/_base/stub";
import { capabilitiesFromList } from "@/providers/_base/types";

export const kayakProvider = createStubProvider({
  id: "kayak",
  name: "KAYAK",
  category: "comparadores_populares",
  capabilities: capabilitiesFromList(["SEARCH_FLIGHTS", "PRICE_ALERTS"]),
  envKey: "KAYAK_API_KEY",
});
