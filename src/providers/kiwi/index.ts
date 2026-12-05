import { createStubProvider } from "@/providers/_base/stub";
import { capabilitiesFromList } from "@/providers/_base/types";

/** Tequila API existe, mas só ativa com KIWI_TEQUILA_API_KEY + adapter autorizado. */
export const kiwiProvider = createStubProvider({
  id: "kiwi",
  name: "Kiwi.com",
  category: "comparadores_populares",
  capabilities: capabilitiesFromList(["SEARCH_FLIGHTS", "FLEXIBLE_DATES"]),
  envKey: "KIWI_TEQUILA_API_KEY",
});
