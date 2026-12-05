import { getRedis } from "./client";

export async function acquireLock(
  key: string,
  ttlMs: number,
): Promise<string | null> {
  try {
    const redis = getRedis();
    if (redis.status !== "ready") await redis.connect();
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const result = await redis.set(key, token, "PX", ttlMs, "NX");
    return result === "OK" ? token : null;
  } catch {
    // sem Redis: permite execução local (single-instance)
    return `local-${Date.now()}`;
  }
}

export async function releaseLock(key: string, token: string): Promise<void> {
  const redis = getRedis();
  const script = `
    if redis.call("get", KEYS[1]) == ARGV[1] then
      return redis.call("del", KEYS[1])
    else
      return 0
    end
  `;
  await redis.eval(script, 1, key, token);
}
