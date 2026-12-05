import { getRedis } from "./client";

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_timeout`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function acquireLock(
  key: string,
  ttlMs: number,
): Promise<string | null> {
  try {
    const redis = getRedis();
    if (redis.status !== "ready") {
      await withTimeout(redis.connect(), 1500, "redis_connect");
    }
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const result = await withTimeout(
      redis.set(key, token, "PX", ttlMs, "NX"),
      1500,
      "redis_lock",
    );
    return result === "OK" ? token : null;
  } catch {
    // sem Redis / timeout: permite execução local (web free-tier sem worker)
    return `local-${Date.now()}`;
  }
}

export async function releaseLock(key: string, token: string): Promise<void> {
  if (token.startsWith("local-")) return;
  try {
    const redis = getRedis();
    const script = `
    if redis.call("get", KEYS[1]) == ARGV[1] then
      return redis.call("del", KEYS[1])
    else
      return 0
    end
  `;
    await withTimeout(redis.eval(script, 1, key, token), 1500, "redis_unlock");
  } catch {
    // não bloqueia a resposta HTTP se o Redis travar
  }
}
