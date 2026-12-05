import Redis from "ioredis";
import { logger } from "@/lib/logger";

const globalForRedis = globalThis as unknown as {
  redis?: Redis;
  redisUnavailableUntil?: number;
};

export function getRedis(): Redis {
  if (globalForRedis.redis) return globalForRedis.redis;

  const url = process.env.REDIS_URL ?? "redis://localhost:6379";
  const redis = new Redis(url, {
    // BullMQ requires null; do not change without updating workers/queues
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
    connectTimeout: 800,
    enableOfflineQueue: false,
    retryStrategy: (times) => {
      if (times > 2) return null;
      return 150;
    },
  });

  redis.on("error", (err) => {
    // evita spam: loga no máximo a cada 30s
    const now = Date.now();
    if (!globalForRedis.redisUnavailableUntil || now > globalForRedis.redisUnavailableUntil) {
      globalForRedis.redisUnavailableUntil = now + 30_000;
      logger.error("redis_error", { message: err.message || "unavailable" });
    }
  });

  globalForRedis.redis = redis;
  return redis;
}

export async function redisPing(): Promise<"ok" | "error"> {
  try {
    const redis = getRedis();
    if (redis.status !== "ready") {
      await Promise.race([
        redis.connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1000)),
      ]);
    }
    const pong = await redis.ping();
    return pong === "PONG" ? "ok" : "error";
  } catch {
    return "error";
  }
}
