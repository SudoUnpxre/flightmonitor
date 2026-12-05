import { NextResponse } from "next/server";
import { evaluateProductionReadiness } from "@/config/runtime";
import { prisma } from "@/infrastructure/database/prisma";
import { getRedis, redisPing } from "@/infrastructure/redis/client";
import { getProviderRegistry } from "@/providers/_base/registry";

const WORKER_HEARTBEAT_KEY = "worker:heartbeat";
const WORKER_HEARTBEAT_MAX_AGE_MS = 60_000;

function providerHealthStatus(runtimeStatus: string): string {
  switch (runtimeStatus) {
    case "AVAILABLE":
      return "ok";
    case "NOT_CONFIGURED":
      return "not_configured";
    case "UNAVAILABLE":
      return "unavailable";
    case "ERROR":
      return "error";
    default:
      return runtimeStatus.toLowerCase();
  }
}

export async function GET() {
  let database: "ok" | "error" = "error";
  let redis: "ok" | "error" = "error";
  let worker: "ok" | "error" | "unknown" = "unknown";
  let workerDetail: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "ok";
  } catch {
    database = "error";
  }

  redis = await redisPing();

  if (redis === "ok") {
    try {
      const client = getRedis();
      const raw = await client.get(WORKER_HEARTBEAT_KEY);
      if (!raw) {
        worker = "error";
        workerDetail = "heartbeat missing — worker offline or not started";
      } else {
        const ts = Number(raw);
        const age = Date.now() - ts;
        if (!Number.isFinite(ts) || age > WORKER_HEARTBEAT_MAX_AGE_MS) {
          worker = "error";
          workerDetail = `heartbeat stale (${age}ms)`;
        } else {
          worker = "ok";
          workerDetail = `heartbeat age ${age}ms`;
        }
      }
    } catch {
      worker = "unknown";
      workerDetail = "could not read heartbeat";
    }
  } else {
    worker = "error";
    workerDetail = "redis offline — cannot verify worker";
  }

  const providers: Record<string, { status: string }> = {};
  for (const p of getProviderRegistry()) {
    providers[p.id] = { status: providerHealthStatus(p.status) };
  }

  const readiness = evaluateProductionReadiness();

  const status =
    database === "ok" && redis === "ok" && worker === "ok"
      ? "ok"
      : database === "ok"
        ? "degraded"
        : "error";

  return NextResponse.json(
    {
      status,
      database,
      redis,
      worker,
      workerDetail,
      providers,
      providerMode: process.env.PROVIDER_MODE ?? "mock",
      providersEnabled: process.env.PROVIDERS_ENABLED ?? null,
      debug: process.env.DEBUG === "true",
      production: {
        ready: readiness.ready,
        waitingForDuffelToken: readiness.waitingForToken,
        blockers: readiness.blockers,
        warnings: readiness.warnings,
      },
    },
    { status: status === "error" ? 503 : 200 },
  );
}
