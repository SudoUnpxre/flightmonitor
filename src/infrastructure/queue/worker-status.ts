import { getRedis, redisPing } from "@/infrastructure/redis/client";

const WORKER_HEARTBEAT_KEY = "worker:heartbeat";
const WORKER_HEARTBEAT_MAX_AGE_MS = 60_000;

/** True only when Redis is up and the worker heartbeat is fresh. */
export async function isWorkerOnline(): Promise<boolean> {
  if ((await redisPing()) !== "ok") return false;
  try {
    const raw = await getRedis().get(WORKER_HEARTBEAT_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts <= WORKER_HEARTBEAT_MAX_AGE_MS;
  } catch {
    return false;
  }
}
