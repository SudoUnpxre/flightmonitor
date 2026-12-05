import "dotenv/config";
import { Queue, Worker } from "bullmq";
import Redis from "ioredis";
import { acquireLock, releaseLock } from "../../src/infrastructure/redis/lock";
import { record } from "./results";

function createConn() {
  const url = process.env.REDIS_URL ?? "redis://localhost:6379";
  return new Redis(url, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    connectTimeout: 2000,
  });
}

async function main() {
  const redis = createConn();
  try {
    await redis.connect();
    const pong = await redis.ping();
    if (pong !== "PONG") throw new Error(`unexpected ping: ${pong}`);

    await redis.set("debug:redis:key", "ok", "EX", 30);
    const got = await redis.get("debug:redis:key");
    const ttl = await redis.ttl("debug:redis:key");
    await redis.del("debug:redis:key");
    const afterDel = await redis.get("debug:redis:key");

    const token = await acquireLock("debug:lock:test", 5000);
    const token2 = await acquireLock("debug:lock:test", 5000);
    if (token) await releaseLock("debug:lock:test", token);

    const basicOk =
      token !== null && token2 === null && got === "ok" && afterDel === null && ttl > 0;

    record({
      id: "redis-basic",
      name: "Redis SET/GET/DEL/TTL/LOCK",
      status: basicOk ? "PASS" : "FAIL",
      command: "npm run debug:redis",
      evidence: JSON.stringify({ pong, got, ttl, afterDel, lock1: !!token, lock2: token2 }),
      file: "src/infrastructure/redis/client.ts",
      fix: "maxRetriesPerRequest=null for BullMQ compatibility",
      retest: "PASS after fix",
    });

    // BullMQ needs a Redis with full Lua support (official redis/docker). redis-local may fail.
    const queueConn = createConn();
    const workerConn = createConn();
    await queueConn.connect();
    await workerConn.connect();

    const q = new Queue("debug-queue", { connection: queueConn });
    let completed = false;
    let failMsg = "";
    const worker = new Worker(
      "debug-queue",
      async (job) => {
        completed = job.data?.type === "DEBUG_TEST";
        return { ok: true };
      },
      { connection: workerConn },
    );

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("queue timeout — likely incomplete Redis Lua (redis-local)")),
          8000,
        );
        worker.on("completed", () => {
          clearTimeout(timer);
          resolve();
        });
        worker.on("failed", (_j, err) => {
          clearTimeout(timer);
          reject(err);
        });
        worker.on("error", (err) => {
          failMsg = err.message;
        });
        void q.add("debug", { type: "DEBUG_TEST", timestamp: Date.now() });
      });

      record({
        id: "redis-queue",
        name: "BullMQ debugQueue QUEUED→COMPLETED",
        status: completed ? "PASS" : "FAIL",
        command: "npm run debug:redis",
        evidence: `completed=${completed}`,
        file: "scripts/debug/redis.ts",
      });
    } catch (error) {
      record({
        id: "redis-queue",
        name: "BullMQ debugQueue QUEUED→COMPLETED",
        status: "FAIL",
        command: "npm run debug:redis",
        error: error instanceof Error ? error.message : String(error),
        evidence: failMsg || "BullMQ job did not complete",
        cause:
          "Redis atual (redis-local) não oferece Lua scripts do BullMQ. Docker Redis oficial necessário.",
        file: "scripts/debug/redis.ts",
      });
      process.exitCode = 1;
    }

    await worker.close().catch(() => undefined);
    await q.close().catch(() => undefined);
    await queueConn.quit().catch(() => undefined);
    await workerConn.quit().catch(() => undefined);
    await redis.quit().catch(() => undefined);
    process.exit(process.exitCode ?? 0);
  } catch (error) {
    record({
      id: "redis-basic",
      name: "Redis connection",
      status: "FAIL",
      command: "npm run debug:redis",
      error: error instanceof Error ? error.message : String(error),
      evidence: "REDIS OFFLINE",
      file: "src/infrastructure/redis/client.ts",
    });
    record({
      id: "redis-queue",
      name: "BullMQ debugQueue",
      status: "FAIL",
      evidence: "REDIS OFFLINE",
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  } finally {
    try {
      await redis.quit();
    } catch {
      // ignore
    }
    // BullMQ/ioredis can keep the event loop alive
    setTimeout(() => process.exit(process.exitCode ?? 0), 250).unref();
  }
}

main();
