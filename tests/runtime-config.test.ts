import { afterEach, describe, expect, it } from "vitest";
import {
  assertDuffelFixtureAllowed,
  clampMonitoringIntervalMinutes,
  evaluateProductionReadiness,
} from "@/config/runtime";

describe("runtime production config", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
  });

  it("clamps monitoring interval to floor", () => {
    process.env.MONITORING_MIN_INTERVAL_MINUTES = "5";
    expect(clampMonitoringIntervalMinutes(1)).toBe(5);
    expect(clampMonitoringIntervalMinutes(30)).toBe(30);
  });

  it("forbids fixture in production", () => {
    Object.assign(process.env, { NODE_ENV: "production", DUFFEL_USE_FIXTURE: "true" });
    expect(() => assertDuffelFixtureAllowed()).toThrow(/forbidden/i);
  });

  it("flags weak AUTH_SECRET as blocker", () => {
    Object.assign(process.env, {
      NODE_ENV: "production",
      DATABASE_URL: "postgres://x",
      REDIS_URL: "redis://localhost:6379",
      AUTH_SECRET: "change-me",
      DEBUG: "false",
      DUFFEL_USE_FIXTURE: "false",
    });
    const r = evaluateProductionReadiness();
    expect(r.ready).toBe(false);
    expect(r.blockers.some((b) => b.includes("AUTH_SECRET"))).toBe(true);
  });
});
