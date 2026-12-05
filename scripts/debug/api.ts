import "dotenv/config";
import { record } from "./results";

const BASE = process.env.APP_URL ?? "http://localhost:3000";

async function hit(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    redirect: "manual",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 200);
  }
  return { status: res.status, json, text };
}

async function main() {
  // health
  try {
    const health = await hit("/api/health");
    const body = health.json as Record<string, unknown>;
    const honest =
      body &&
      typeof body === "object" &&
      "database" in body &&
      "redis" in body &&
      "worker" in body &&
      "providers" in body;
    record({
      id: "api-health",
      name: "GET /api/health structure",
      status: honest ? "PASS" : "FAIL",
      command: `GET ${BASE}/api/health`,
      evidence: JSON.stringify(body),
      file: "src/app/api/health/route.ts",
    });
  } catch (error) {
    record({
      id: "api-health",
      name: "GET /api/health",
      status: "FAIL",
      error: error instanceof Error ? error.message : String(error),
      cause: "App server offline?",
    });
  }

  // unauthenticated protected routes
  const protectedPaths = [
    "/api/searches",
    "/api/providers",
    "/api/searches/does-not-exist",
  ];
  for (const path of protectedPaths) {
    try {
      const res = await hit(path);
      record({
        id: `api-401-${path}`,
        name: `Unauth ${path}`,
        status: res.status === 401 ? "PASS" : "FAIL",
        command: `GET ${path}`,
        evidence: `status=${res.status}`,
        file: "src/lib/api-auth.ts",
      });
    } catch (error) {
      record({
        id: `api-401-${path}`,
        name: `Unauth ${path}`,
        status: "FAIL",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // public pages
  for (const path of ["/login", "/register"]) {
    try {
      const res = await hit(path);
      record({
        id: `page-${path}`,
        name: `Public page ${path}`,
        status: res.status === 200 ? "PASS" : "FAIL",
        evidence: `status=${res.status}`,
      });
    } catch (error) {
      record({
        id: `page-${path}`,
        name: `Public page ${path}`,
        status: "FAIL",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // register validation 400
  try {
    const res = await hit("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email: "bad", password: "1", name: "x" }),
    });
    record({
      id: "api-register-400",
      name: "POST /api/auth/register invalid → 400",
      status: res.status === 400 ? "PASS" : "FAIL",
      evidence: `status=${res.status} body=${JSON.stringify(res.json)}`,
      file: "src/app/api/auth/register/route.ts",
    });
  } catch (error) {
    record({
      id: "api-register-400",
      name: "POST /api/auth/register invalid",
      status: "FAIL",
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
