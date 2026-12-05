import "dotenv/config";
import { evaluateProductionReadiness, isDuffelLiveConfigured } from "../src/config/runtime";
import { getProviderById, resetProviderRegistryCache } from "../src/providers/_base/registry";

async function main() {
  resetProviderRegistryCache();
  const readiness = evaluateProductionReadiness();
  const duffel = getProviderById("duffel");

  console.log("PRODUCTION CHECK");
  console.log("");
  console.log("Core:");
  console.log(`  ready: ${readiness.ready ? "YES" : "NO"}`);
  console.log(`  NODE_ENV: ${process.env.NODE_ENV ?? "undefined"}`);
  console.log(`  PROVIDER_MODE: ${process.env.PROVIDER_MODE ?? "mock"}`);
  console.log(`  PROVIDERS_ENABLED: ${process.env.PROVIDERS_ENABLED ?? "(none)"}`);
  console.log("");
  console.log("Duffel:");
  console.log(`  runtime status: ${duffel?.status ?? "missing"}`);
  console.log(`  live configured: ${isDuffelLiveConfigured() ? "YES" : "NO"}`);
  console.log(`  waiting for token: ${readiness.waitingForToken ? "YES" : "NO"}`);
  console.log("");

  if (readiness.blockers.length) {
    console.log("Blockers:");
    for (const b of readiness.blockers) console.log(`  - ${b}`);
    console.log("");
  }
  if (readiness.warnings.length) {
    console.log("Warnings:");
    for (const w of readiness.warnings) console.log(`  - ${w}`);
    console.log("");
  }

  if (!readiness.ready) {
    console.log("VERDICT: NOT READY FOR PRODUCTION");
    process.exit(1);
  }

  if (readiness.waitingForToken) {
    console.log("VERDICT: READY FOR DEPLOY — awaiting DUFFEL_API_TOKEN for live prices");
    process.exit(0);
  }

  console.log("VERDICT: READY FOR PRODUCTION + DUFFEL LIVE");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
